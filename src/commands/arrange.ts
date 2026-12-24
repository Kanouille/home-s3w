// Poser des présences dans un lieu sans déranger les autres. Partagé par les commandes.

import { blocksIn, positionOf, restOn, sameCell, type Spot } from '../domain/blocks';
import type { Cell, Id, Placement, SeuilDocument } from '../domain/document';
import { cleanBlockCell, cleanCell } from '../domain/geometry';
import { bodiesIn, inFloor, layOut, placeFloor, placeNear, spotOf, type Layout } from '../domain/layout';
import { isBlock } from '../domain/placements';
import { refuse } from './command';

export const shownLayout = (doc: SeuilDocument, placeId: Id): Layout =>
  layOut(bodiesIn(doc, placeId), placeFloor(doc, doc.places[placeId]));

/** Où des présences sont montrées, à l'instant : à lire avant de les changer de lieu. */
export const spotsOf = (placements: readonly Placement[], shown: Layout): Map<Id, Spot> =>
  new Map(placements.map((placement) => [placement.id, spotOf(placement, shown.get(placement.id)!)]));

/**
 * Enregistre les cases affichées. Tant que rien n'a été posé à la main, les cases sont automatiques :
 * sans cela, déplacer un élément ferait glisser les suivants. Le débordement, lui, reste automatique.
 */
export function freeze(doc: SeuilDocument, placeId: Id, shown: Layout): void {
  const floor = placeFloor(doc, doc.places[placeId]);
  for (const [id, cell] of shown) {
    const placement = doc.placements[id];
    if (placement?.placeId !== placeId || !inFloor(floor, cell)) continue;
    // Un cube, ou ce qui est accroché, est déjà où on l'a mis.
    if (placement.cell && (isBlock(doc, placement) || placement.mount?.facing !== undefined)) continue;
    if (placement.mount && !(placement.cell && sameCell(placement.cell, cell))) delete placement.mount;
    placement.cell = cell;
  }
}

/** Pose des présences du lieu au plus près des places voulues ; les autres restent où shown les montre. */
export function settle(doc: SeuilDocument, placeId: Id, wanted: ReadonlyMap<Id, Spot>, shown: Layout): void {
  const floor = placeFloor(doc, doc.places[placeId]);
  freeze(doc, placeId, new Map([...shown].filter(([id]) => !wanted.has(id))));
  const cells: Layout = new Map();
  for (const [id, { cell, mount }] of wanted) {
    const placement = doc.placements[id];
    cells.set(id, cell);
    // Dès maintenant : ce qui est accroché n'occupe pas de case.
    if (mount?.facing !== undefined) Object.assign(placement, { cell, mount });
    else delete placement.mount;
  }
  const placed = placeNear(bodiesIn(doc, placeId), floor, cells, shown);
  const blocks = blocksIn(doc, placeId, floor);
  for (const [id, cell] of placed) {
    const placement = doc.placements[id];
    placement.cell = cell;
    if (isBlock(doc, placement) || placement.mount) continue;
    const { cell: asked, mount: kept } = wanted.get(id)!;
    const mount = (sameCell(asked, cell) && kept) || restOn(blocks, cell);
    if (mount) placement.mount = mount;
  }
}

/** Une case saisie peut être illisible : elle est arrondie, ou refusée. */
export const readCell = (value: Cell): Cell =>
  cleanCell(value.map(Math.round)) ?? refuse('invalid-params', 'cell');
/** Celle d'un cube peut être fractionnaire. */
export const readCellFor = (isBlockCell: boolean, value: Cell): Cell =>
  isBlockCell ? (cleanBlockCell(value) ?? refuse('invalid-params', 'cell')) : readCell(value);

/**
 * Places voulues d'un groupe posé en at : la première présence y va, les autres gardent leur écart
 * avec elle. Sans disposition d'origine commune, toutes visent at et se rangent autour.
 */
export function around(
  doc: SeuilDocument,
  at: Spot,
  placements: readonly Placement[],
  origin: ReadonlyMap<Id, Spot> | null,
): Map<Id, Spot> {
  const anchor = origin?.get(placements[0]?.id);
  if (!origin || !anchor) return new Map(placements.map(({ id }) => [id, { cell: at.cell }]));
  const start = positionOf(anchor);
  const shift = positionOf(at).map((n, i) => n - start[i]);
  return new Map(
    placements.map((placement, i): [Id, Spot] => {
      const { cell, mount } = origin.get(placement.id)!;
      if (i === 0) return [placement.id, at];
      if (isBlock(doc, placement)) return [placement.id, { cell: cell.map((n, k) => n + shift[k]) as Cell }];
      const moved = cell.map((n, k) => n + Math.round(shift[k])) as Cell;
      if (!mount) return [placement.id, { cell: moved }];
      const offset = mount.offset.map((n, k) => n + shift[k] - Math.round(shift[k])) as Cell;
      return [placement.id, { cell: moved, mount: { ...mount, offset } }];
    }),
  );
}
