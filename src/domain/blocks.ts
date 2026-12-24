// Cubes : des volumes de décor (mur, étagère, estrade…). Ils ne prennent aucune case et se traversent.
//
// Aucun lien n'est gardé entre un cube et ce qui est posé dessus ou accroché à ses côtés : l'objet retient
// seulement son écart à sa case (Mount). Déplacer ou supprimer un cube ne touche donc à rien d'autre.
//
// Tout se mesure ici en cases, et en niveaux pour la hauteur.

import type { Cell, Id, Item, Mount, SeuilDocument, Size } from './document';
import { BLOCK_GRAIN, CENTER_LEVEL, NORMAL_SIZE } from './geometry';
import type { Floor } from './layout';
import { isBlock, placementsIn } from './placements';

export interface Block {
  id: Id;
  min: Cell;
  max: Cell;
  /** Porte ce qu'on lâche dessus. Faux : les objets y entrent. */
  solid: boolean;
  /** Ses côtés sont plats : on peut y accrocher. */
  flat: boolean;
}

/** Case, et écart à cette case de ce qui repose sur un cube ou y est accroché. */
export interface Spot {
  cell: Cell;
  mount?: Mount;
}

const EPSILON = 1e-6;
/** Pas du glisser, en cases ou en niveaux. */
export const BLOCK_STEP = 0.25;
/** Un côté plus petit est un chant : on n'y accroche rien. */
const MIN_SIDE = 0.5;

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const round = (n: number) => Math.round(n) + 0; // + 0 : jamais −0
const tidy = (n: number) => Number((round(n / BLOCK_GRAIN) * BLOCK_GRAIN).toFixed(3));
const snap = (n: number) => round(n / BLOCK_STEP) * BLOCK_STEP;

export const opacityOf = (item: Item | undefined) => Number(item?.fields.opacity ?? 1);
/** Translucide et assez grand pour contenir un objet : les objets y entrent au lieu de s'y poser. */
export const isHollow = (opacity: number, size: Size) => opacity < 1 && Math.min(...size) >= 1;

export const positionOf = ({ cell, mount }: Spot): Cell =>
  mount ? (cell.map((n, i) => n + mount.offset[i]) as Cell) : cell;

export const sameCell = (a: Cell, b: Cell) => a.every((n, i) => Math.abs(n - b[i]) < EPSILON);

/** Ramène un cube dans les limites du lieu. Sa position est le milieu de sa base. */
export function fitBlock(floor: Floor, [x, y, z]: Cell, [w, h, d]: Size): Cell {
  const fit = (n: number, length: number, low: number, high: number) =>
    high - low <= length ? (low + high) / 2 : clamp(n, low + length / 2, high - length / 2);
  return [
    tidy(fit(x, w, floor.minX - 0.5, floor.maxX + 0.5)),
    tidy(clamp(y, 0, Math.max(0, floor.levels - h))),
    tidy(fit(z, d, floor.minZ - 0.5, floor.maxZ + 0.5)),
  ];
}

export function boxOf([x, y, z]: Cell, [w, h, d]: Size): { min: Cell; max: Cell } {
  return {
    min: [tidy(x - w / 2), tidy(y), tidy(z - d / 2)],
    max: [tidy(x + w / 2), tidy(y + h), tidy(z + d / 2)],
  };
}

export function blocksIn(doc: SeuilDocument, placeId: Id, floor: Floor): Block[] {
  return placementsIn(doc, placeId)
    .filter((placement) => isBlock(doc, placement))
    .map(({ id, target, cell = [0, 0, 0], size = NORMAL_SIZE, shape = 'cube' }) => ({
      id,
      ...boxOf(fitBlock(floor, cell, size), size),
      solid: !isHollow(opacityOf(doc.items[target.id]), size),
      flat: shape === 'cube',
    }));
}

/** Aligne les bords d'un cube sur les quarts de case, et sa base sur les quarts de niveau. */
export function snapBlock([x, y, z]: Cell, [w, , d]: Size): Cell {
  const edge = (n: number, length: number) => tidy(snap(n - length / 2) + length / 2);
  return [edge(x, w), snap(y), edge(z, d)];
}

// ---------- Empiler ----------

const overlaps = (a: { min: Cell; max: Cell }, b: { min: Cell; max: Cell }, axis: number) =>
  a.min[axis] < b.max[axis] - EPSILON && a.max[axis] > b.min[axis] + EPSILON;

const below = (blocks: readonly Block[], cell: Cell, size: Size) => {
  const box = boxOf(cell, size);
  return blocks.filter((block) => block.solid && overlaps(box, block, 0) && overlaps(box, block, 2));
};

/** Premier niveau, à partir de base, où un cube tient sans traverser ceux qui portent : dessus, ou dessous. */
export function stackLevel(blocks: readonly Block[], cell: Cell, size: Size, base = 0): number {
  const column = below(blocks, cell, size);
  let level = base;
  for (;;) {
    const box = boxOf([cell[0], level, cell[2]], size);
    const inTheWay = column.filter((block) => overlaps(box, block, 1));
    if (!inTheWay.length) return level;
    level = Math.max(...inTheWay.map((block) => block.max[1]));
  }
}

/** Le cube repose-t-il sur le sol ou sur un autre ? Sinon il est suspendu. */
export const isSupported = (blocks: readonly Block[], cell: Cell, size: Size) =>
  cell[1] < EPSILON || below(blocks, cell, size).some(({ max }) => Math.abs(max[1] - cell[1]) < EPSILON);

// ---------- Poser et accrocher ----------

/** Colonne ou rangée où se poser sur un cube, au plus près de n. Plus étroit qu'une case : son milieu. */
function nearestOn({ min, max }: Block, axis: number, n: number): number {
  const first = Math.ceil(min[axis] - EPSILON);
  const last = Math.floor(max[axis] + EPSILON);
  return first <= last ? clamp(round(n), first, last) + 0 : (min[axis] + max[axis]) / 2;
}

/** Dessus du cube qui porte une case, s'il y en a un à ce niveau. */
export function restOn(blocks: readonly Block[], [x, level, z]: Cell): Mount | undefined {
  let best: Mount | undefined;
  let top = -Infinity;
  for (const block of blocks) {
    const height = block.max[1];
    if (round(height) !== level || height <= top) continue;
    const at = [nearestOn(block, 0, x), nearestOn(block, 2, z)];
    if (round(at[0]) !== x || round(at[1]) !== z) continue;
    top = height;
    best = { offset: [at[0] - x, height - level, at[1] - z] };
  }
  return best;
}

/** Hauteur de la surface juste sous une position : un cube, sinon le sol. */
export const groundUnder = (blocks: readonly Block[], [x, y, z]: Cell): number =>
  blocks.reduce((highest, { min, max }) => {
    const inside =
      x >= min[0] - EPSILON && x <= max[0] + EPSILON && z >= min[2] - EPSILON && z <= max[2] + EPSILON;
    return inside && max[1] <= y + EPSILON ? Math.max(highest, max[1]) : highest;
  }, 0);

/** Le centre d'un objet posé dans cette case serait-il caché dans un cube ? */
export const isBuried = (blocks: readonly Block[], [x, level, z]: Cell) =>
  blocks.some(({ solid, min, max }) => {
    const center = [x, level + CENTER_LEVEL, z];
    return solid && center.every((n, axis) => n > min[axis] && n < max[axis]);
  });

/** Niveau d'où un objet se voit, en montant depuis sa case ; borné par la hauteur du lieu. */
export function openCell(blocks: readonly Block[], floor: Floor, [x, level, z]: Cell): Cell {
  let open = level;
  while (open < floor.levels - 1 && isBuried(blocks, [x, open, z])) open++;
  return [x, open, z];
}

export interface Hit {
  block: Block;
  point: Cell;
  /** Axe de la face touchée, et son sens. */
  axis: number;
  side: 1 | -1;
  /** Distance le long du rayon, en multiples de direction. */
  distance: number;
}

/** Première face touchée par un rayon. Un cube où l'on se trouve, ou creux, ne l'arrête pas. */
export function castOnBlocks(blocks: readonly Block[], origin: Cell, direction: Cell): Hit | null {
  let nearest: Hit | null = null;
  for (const block of blocks) {
    if (!block.solid) continue;
    let enter = -Infinity;
    let leave = Infinity;
    let axis = 0;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(direction[i]) < 1e-9) {
        if (origin[i] < block.min[i] || origin[i] > block.max[i]) enter = Infinity;
        continue;
      }
      const a = (block.min[i] - origin[i]) / direction[i];
      const b = (block.max[i] - origin[i]) / direction[i];
      if (Math.min(a, b) > enter) {
        enter = Math.min(a, b);
        axis = i;
      }
      leave = Math.min(leave, Math.max(a, b));
    }
    if (enter <= 0 || enter > leave || (nearest && enter >= nearest.distance)) continue;
    nearest = {
      block,
      point: origin.map((n, i) => n + direction[i] * enter) as Cell,
      axis,
      side: direction[axis] > 0 ? -1 : 1,
      distance: enter,
    };
  }
  return nearest;
}

/** Où se pose un objet lâché sur une face ; null si elle ne peut pas le recevoir. */
export function landOn(blocks: readonly Block[], hit: Hit, floor: Floor, canHang: boolean): Spot | null {
  const { block, point, axis, side } = hit;
  const { min, max } = block;
  const isEdge = max[1] - min[1] < MIN_SIDE;
  if (axis !== 1 && !isEdge) {
    const along = axis === 0 ? 2 : 0;
    if (!canHang || !block.flat || max[along] - min[along] < MIN_SIDE) return null;
    const at: Cell = [...point];
    at[along] = clamp(snap(point[along]), min[along], max[along]);
    at[1] = clamp(snap(point[1]), min[1], max[1]) - CENTER_LEVEL;
    at[axis] = side > 0 ? max[axis] : min[axis];
    const cell: Cell = [round(at[0]), clamp(round(at[1]), 0, floor.levels - 1), round(at[2])];
    const facing = (axis === 0 ? 90 : 0) + (side > 0 ? 0 : 180);
    return { cell, mount: { offset: at.map((n, i) => n - cell[i]) as Cell, facing } };
  }
  if (axis === 1 && side < 0) return null;
  const level = round(max[1]);
  if (level >= floor.levels) return null;
  const cell: Cell = [round(nearestOn(block, 0, point[0])), level, round(nearestOn(block, 2, point[2]))];
  return { cell, mount: restOn(blocks, cell) };
}
