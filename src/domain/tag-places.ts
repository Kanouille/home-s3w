// Lieux de tags : chaque terme du thésaurus s'ouvre comme un lieu. Rien n'en est enregistré : ils sont
// déduits du document, dans une vue qui l'augmente de lieux et de présences.
//
//   Accueil → « Tags » → une porte par terme de premier rang → ses termes plus précis…
//
// Le lieu d'un terme montre les portes de ses termes plus précis, puis des renvois vers tous les objets
// qui portent ce terme ou un terme plus précis.

import { DEFAULT_GRID, type Grid, type Id, type Placement, type Place, type SeuilDocument } from './document';
import { bodiesIn, growToFit, placeFloor } from './layout';
import { fold } from './text';

/** Le lieu « Tags », derrière la porte de l'Accueil. */
export const TAGS_ID = 'tags';
const TERM = 'term:';
const GENERATED = 'tagged:';

export const termPlaceId = (termId: Id): Id => TERM + termId;
/** Terme que montre un lieu ; null pour un lieu ordinaire, ou « Tags ». */
export const termOf = (placeId: Id): Id | null =>
  placeId.startsWith(TERM) ? placeId.slice(TERM.length) : null;
export const isTagPlace = (placeId: Id) => placeId === TAGS_ID || placeId.startsWith(TERM);
/** Présence déduite des tags : elle ne se déplace pas et n'est pas enregistrée. */
export const isGenerated = (placementId: Id) => placementId.startsWith(GENERATED);

const views = new WeakMap<SeuilDocument, SeuilDocument>();

/** Le document, augmenté des lieux de tags. Calculé une fois par état du document. */
export function withTagPlaces(doc: SeuilDocument, tagsName = 'Tags'): SeuilDocument {
  const known = views.get(doc);
  if (known) return known;
  const view = { ...doc, places: { ...doc.places }, placements: { ...doc.placements } };
  views.set(doc, view);

  const addPlace = (id: Id, name: string, content: Pick<Placement, 'target' | 'kind'>[]) => {
    const placementIds = content.map(({ target, kind }) => {
      const placement: Placement = { id: `${GENERATED}${id}/${target.id}`, placeId: id, target, kind };
      view.placements[placement.id] = placement;
      return placement.id;
    });
    let grid: Grid | undefined;
    const place: Place = {
      id,
      name,
      tags: [],
      placementIds,
      // Seulement pour les lieux qu'on regarde : mesurer un lieu demande de le ranger en entier.
      get grid() {
        return (grid ??= growToFit(bodiesIn(view, id), DEFAULT_GRID, (g) => placeFloor(view, place, g), 0));
      },
    };
    view.places[id] = place;
  };

  const terms = Object.values(doc.terms).sort((a, b) => fold(a.label).localeCompare(fold(b.label)));
  const narrower = new Map<Id, Id[]>();
  for (const { id, broader } of terms)
    for (const parent of broader) narrower.set(parent, [...(narrower.get(parent) ?? []), id]);

  const carriers = new Map<Id, Placement['target'][]>();
  const index = (kind: 'item' | 'place', { id, tags }: { id: Id; tags: Id[] }) => {
    for (const tag of tags) {
      const list = carriers.get(tag);
      if (list) list.push({ kind, id });
      else carriers.set(tag, [{ kind, id }]);
    }
  };
  for (const place of Object.values(doc.places)) index('place', place);
  for (const item of Object.values(doc.items)) index('item', item);

  // La porte d'un terme est une instance : c'est par elle qu'on y arrive. Un objet n'y est qu'un renvoi.
  const doorTo = (termId: Id) =>
    ({ target: { kind: 'place', id: termPlaceId(termId) }, kind: 'instance' }) as const;
  addPlace(
    TAGS_ID,
    tagsName,
    terms.filter(({ broader }) => !broader.length).map(({ id }) => doorTo(id)),
  );
  for (const { id, label } of terms) {
    const covered = new Set([id]);
    for (const term of covered) for (const child of narrower.get(term) ?? []) covered.add(child);
    const objects = new Map([...covered].flatMap((term) => carriers.get(term) ?? []).map((o) => [o.id, o]));
    addPlace(termPlaceId(id), label, [
      ...(narrower.get(id) ?? []).map(doorTo),
      ...[...objects.values()]
        .sort((a, b) => Number(b.kind === 'place') - Number(a.kind === 'place'))
        .map((target) => ({ target, kind: 'shortcut' }) as const),
    ]);
  }
  return view;
}

/** Nombre d'objets que montre le lieu d'un terme, portes de termes exclues. */
export const countTagged = (view: SeuilDocument, termId: Id): number =>
  view.places[termPlaceId(termId)]?.placementIds.filter((id) => view.placements[id].kind === 'shortcut')
    .length ?? 0;
