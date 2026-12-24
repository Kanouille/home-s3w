// Présences : poser, retirer, compter. Ces fonctions modifient le document qu'on leur donne ;
// elles ne s'appellent que depuis une commande (src/commands), sur un brouillon.
//
// Deux invariants, vérifiés par findProblems (integrity.ts) :
//   - une présence est listée une seule fois, dans le lieu qu'elle désigne ;
//   - les instances de lieux ne forment jamais de boucle. Un lieu supprimé emporte donc son contenu
//     sans laisser d'îlot inaccessible. Un raccourci, lui, peut boucler : il ne contient rien.

import {
  newId,
  type Id,
  type Item,
  type Place,
  type Placement,
  type SeuilDocument,
  type TargetRef,
} from './document';
import { typeOf } from './item-types';
import { forgetItems } from './relations';

const GENERATED = 'tagged:';
export const generatedId = (placeId: Id, targetId: Id): Id => `${GENERATED}${placeId}/${targetId}`;
/** Présence déduite des tags (tag-places.ts) : elle ne se déplace pas et n'est pas enregistrée. */
export const isGenerated = (placementId: Id) => placementId.startsWith(GENERATED);

export const sameTarget = (a: TargetRef, b: TargetRef) => a.kind === b.kind && a.id === b.id;

export function targetOf(doc: SeuilDocument, target: TargetRef): Item | Place | undefined {
  return target.kind === 'item' ? doc.items[target.id] : doc.places[target.id];
}

export function targetName(doc: SeuilDocument, target: TargetRef): string | undefined {
  return target.kind === 'item' ? doc.items[target.id]?.title : doc.places[target.id]?.name;
}

export const placementsIn = (doc: SeuilDocument, placeId: Id): Placement[] =>
  (doc.places[placeId]?.placementIds ?? []).map((id) => doc.placements[id]);

/** Présence d'un cube. Dans le lieu d'un tag, un cube n'est qu'un renvoi parmi d'autres, rangé comme eux. */
export const isBlock = (doc: SeuilDocument, { id, target }: Placement) =>
  target.kind === 'item' && typeOf(doc.items[target.id]?.type ?? '')?.display === 'block' && !isGenerated(id);

export const placementsOf = (doc: SeuilDocument, target: TargetRef): Placement[] =>
  Object.values(doc.placements).filter((placement) => sameTarget(placement.target, target));

export const instancesOf = (doc: SeuilDocument, target: TargetRef): Placement[] =>
  placementsOf(doc, target).filter((placement) => placement.kind === 'instance');

export const isBroken = (doc: SeuilDocument, placement: Placement) => !targetOf(doc, placement.target);

/** Lieux contenus dans rootId, à toute profondeur, lui compris (raccourcis non suivis). */
export function placesWithin(doc: SeuilDocument, rootId: Id): Set<Id> {
  const seen = new Set<Id>([rootId]);
  // Un Set se parcourt en incluant ce qu'on y ajoute en route.
  for (const placeId of seen) {
    for (const placement of placementsIn(doc, placeId)) {
      if (placement.kind === 'instance' && placement.target.kind === 'place') seen.add(placement.target.id);
    }
  }
  return seen;
}

/** Instances de lieux qui ramènent à un lieu déjà traversé depuis startId. Vide dans un document sain. */
export function loopingInstances(doc: SeuilDocument, startId: Id): Placement[] {
  const looping: Placement[] = [];
  const done = new Set<Id>();
  const open = new Set<Id>();
  // Parcours en profondeur sans récursion : une arborescence importée peut être très profonde.
  const stack: { placeId: Id; next: number }[] = [{ placeId: startId, next: 0 }];
  open.add(startId);
  while (stack.length) {
    const step = stack[stack.length - 1];
    const placement = doc.placements[doc.places[step.placeId].placementIds[step.next++]];
    if (!placement) {
      open.delete(step.placeId);
      done.add(step.placeId);
      stack.pop();
      continue;
    }
    if (placement.kind !== 'instance' || placement.target.kind !== 'place') continue;
    const { id } = placement.target;
    if (open.has(id)) looping.push(placement);
    else if (!done.has(id)) {
      open.add(id);
      stack.push({ placeId: id, next: 0 });
    }
  }
  return looping;
}

/** Poser le lieu targetId dans placeId formerait-il une boucle ? */
export const wouldLoop = (doc: SeuilDocument, targetId: Id, placeId: Id) =>
  placesWithin(doc, targetId).has(placeId);

export function attach(
  doc: SeuilDocument,
  placeId: Id,
  placement: Omit<Placement, 'id' | 'placeId'>,
): Placement {
  const created: Placement = { ...placement, id: newId(), placeId };
  doc.placements[created.id] = created;
  doc.places[placeId].placementIds.push(created.id);
  return doc.placements[created.id];
}

export function moveTo(doc: SeuilDocument, placementId: Id, placeId: Id): void {
  const placement = doc.placements[placementId];
  unlist(doc, placement);
  placement.placeId = placeId;
  // Un cube n'a besoin d'aucune place libre : un décor envoyé ailleurs garde sa disposition.
  if (!isBlock(doc, placement)) delete placement.cell;
  delete placement.mount;
  doc.places[placeId].placementIds.push(placementId);
}

function unlist(doc: SeuilDocument, placement: Placement) {
  const place = doc.places[placement.placeId];
  const index = place?.placementIds.indexOf(placement.id) ?? -1;
  if (index >= 0) place.placementIds.splice(index, 1);
}

export interface Removal {
  placements: number;
  items: number;
  places: number;
}

/**
 * Retire des présences. Un objet qui perd sa dernière instance disparaît ; un lieu emporte alors
 * ses propres présences, de proche en proche. Les raccourcis vers un objet disparu restent, rompus.
 */
export function detach(doc: SeuilDocument, placementIds: readonly Id[]): Removal {
  const removal: Removal = { placements: 0, items: 0, places: 0 };
  // Nombre d'instances par objet, compté une fois : sans cela, vider un grand lieu serait quadratique.
  const instances = new Map<Id, number>();
  for (const placement of Object.values(doc.placements)) {
    if (placement.kind === 'instance') {
      instances.set(placement.target.id, (instances.get(placement.target.id) ?? 0) + 1);
    }
  }
  const lost = new Map<Id, string>();
  const queue = [...placementIds];
  const roots = new Set(placementIds);
  for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
    const placement = doc.placements[id];
    if (!placement) continue;
    const { target, kind } = placement;
    // Le contenu d'un lieu supprimé n'a pas à être retiré d'une liste qui disparaît avec lui.
    if (roots.has(id)) unlist(doc, placement);
    delete doc.placements[id];
    removal.placements++;
    if (kind !== 'instance') continue;
    const left = (instances.get(target.id) ?? 1) - 1;
    instances.set(target.id, left);
    if (left > 0) continue;
    const name = targetName(doc, target);
    if (name === undefined) continue;
    lost.set(target.id, name);
    if (target.kind === 'item') {
      delete doc.items[target.id];
      removal.items++;
    } else {
      queue.push(...doc.places[target.id].placementIds);
      delete doc.places[target.id];
      removal.places++;
    }
  }
  if (removal.items) forgetItems(doc.items, new Set(lost.keys()));
  if (lost.size) {
    for (const placement of Object.values(doc.placements)) {
      const name = lost.get(placement.target.id);
      if (name !== undefined) placement.lostName = name;
    }
  }
  return removal;
}
