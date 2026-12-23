// Chemin parcouru : les lieux traversés, de l'Accueil au lieu affiché. Un lieu peut être présent à
// plusieurs endroits : c'est le chemin, et non le lieu, qui dit où ramène la porte de retour.

import type { Id, SeuilDocument } from './document';
import { placementsIn, placementsOf } from './placements';
import { TAGS_ID } from './tag-places';

/**
 * Chemin de l'Accueil à un lieu par sa première instance. Un lieu présent à plusieurs endroits a
 * plusieurs chemins : l'interface donne plutôt celui qu'on a suivi.
 */
export function defaultTrail(doc: SeuilDocument, placeId: Id): Id[] {
  const trail = [placeId];
  while (trail[0] !== doc.homeId) {
    if (trail[0] === TAGS_ID) return [doc.homeId, ...trail];
    const parent = placementsOf(doc, { kind: 'place', id: trail[0] }).find((p) => p.kind === 'instance');
    if (!parent || trail.includes(parent.placeId)) break;
    trail.unshift(parent.placeId);
  }
  return trail;
}

/** Chemin après avoir franchi une porte. Une porte vers un lieu déjà traversé y ramène. */
export function trailInto(trail: readonly Id[], placeId: Id): Id[] {
  const known = trail.indexOf(placeId);
  return known >= 0 ? trail.slice(0, known + 1) : [...trail, placeId];
}

/** La porte « Tags » de l'Accueil n'est pas une présence : elle est toujours là. */
const leadsTo = (doc: SeuilDocument, from: Id, to: Id) =>
  (from === doc.homeId && to === TAGS_ID) ||
  placementsIn(doc, from).some(({ target }) => target.kind === 'place' && target.id === to);

/**
 * Chemin encore valable après une modification. Lieu déplacé : on y reste, par son nouveau chemin.
 * Lieu supprimé : on revient au plus proche qui existe encore sur le chemin.
 */
export function repairTrail(doc: SeuilDocument, trail: Id[]): Id[] {
  const cut = trail.findIndex(
    (id, i) => !doc.places[id] || (i ? !leadsTo(doc, trail[i - 1], id) : id !== doc.homeId),
  );
  if (cut < 0 && trail.length) return trail;
  const here = trail[trail.length - 1];
  if (here && doc.places[here]) return defaultTrail(doc, here);
  return cut > 0 ? trail.slice(0, cut) : [doc.homeId];
}

export interface PlacePath {
  id: Id;
  /** Noms des lieux traversés, Accueil exclu, jusqu'à celui-ci. Vide pour l'Accueil. */
  names: string[];
}

/** Tous les lieux, chacun une fois, dans l'ordre de l'arborescence. */
export function placePaths(doc: SeuilDocument): PlacePath[] {
  const paths: PlacePath[] = [];
  const seen = new Set<Id>();
  const stack: PlacePath[] = [{ id: doc.homeId, names: [] }];
  for (let path = stack.pop(); path; path = stack.pop()) {
    if (seen.has(path.id)) continue;
    seen.add(path.id);
    paths.push(path);
    const { names } = path;
    const inside = placementsIn(doc, path.id).filter(
      (p) => p.kind === 'instance' && p.target.kind === 'place',
    );
    for (const { target } of inside.reverse()) {
      stack.push({ id: target.id, names: [...names, doc.places[target.id].name] });
    }
  }
  return paths;
}
