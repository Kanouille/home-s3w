// Poser des présences dans un lieu sans déranger les autres. Partagé par les commandes.

import type { Cell, Id, Placement, SeuilDocument } from '../domain/document';
import { cleanCell } from '../domain/geometry';
import { bodiesIn, inFloor, layOut, placeFloor, placeNear, type Layout } from '../domain/layout';
import { refuse } from './command';

export const shownLayout = (doc: SeuilDocument, placeId: Id): Layout =>
  layOut(bodiesIn(doc, placeId), placeFloor(doc, doc.places[placeId]));

/**
 * Enregistre les cases affichées. Tant que rien n'a été posé à la main, les cases sont automatiques :
 * sans cela, déplacer un élément ferait glisser les suivants. Le débordement, lui, reste automatique.
 */
export function freeze(doc: SeuilDocument, placeId: Id, shown: Layout): void {
  const floor = placeFloor(doc, doc.places[placeId]);
  for (const [id, cell] of shown) {
    if (doc.placements[id]?.placeId === placeId && inFloor(floor, cell)) doc.placements[id].cell = cell;
  }
}

/** Pose des présences du lieu au plus près des cases voulues ; les autres restent où shown les montre. */
export function settle(doc: SeuilDocument, placeId: Id, wanted: Layout, shown: Layout): Layout {
  const placed = placeNear(bodiesIn(doc, placeId), placeFloor(doc, doc.places[placeId]), wanted, shown);
  freeze(doc, placeId, new Map([...shown].filter(([id]) => !wanted.has(id))));
  for (const [id, cell] of placed) doc.placements[id].cell = cell;
  return placed;
}

/** Une case saisie peut être illisible : elle est arrondie, ou refusée. */
export const readCell = (value: Cell): Cell =>
  cleanCell(value.map(Math.round)) ?? refuse('invalid-params', 'cell');

/**
 * Cases voulues d'un groupe posé en at : la première présence y va, les autres gardent leur écart
 * avec elle. Sans disposition d'origine commune, toutes visent at et se rangent autour.
 */
export function around(at: Cell, placements: readonly Placement[], origin: Layout | null): Layout {
  const anchor = origin?.get(placements[0]?.id);
  return new Map(
    placements.map(({ id }) => {
      const from = origin?.get(id);
      const cell: Cell =
        anchor && from
          ? [at[0] + from[0] - anchor[0], at[1] + from[1] - anchor[1], at[2] + from[2] - anchor[2]]
          : at;
      return [id, cell];
    }),
  );
}
