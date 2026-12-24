// Placement sur le damier : quelles cases un élément occupe, où il va quand il n'a pas de case.
// Repris de la v0.29 (lib/space.ts). Aucune dépendance à three.js ni au navigateur.

import { boxOf, fitBlock, isBuried, isHollow, opacityOf, sameCell, type Block, type Spot } from './blocks';
import type { Cell, Grid, Id, Place, Placement, SeuilDocument, Size } from './document';
import {
  CELL,
  cleanSize,
  FLOAT_HEIGHT,
  FLOOR_SHAPES,
  GRID_LIMITS,
  knownShape,
  LEVEL_HEIGHT,
  NORMAL_SIZE,
  type FloorShape,
} from './geometry';
import { typeOf } from './item-types';
import { isBlock, placementsIn } from './placements';

export { CELL, FLOAT_HEIGHT, LEVEL_HEIGHT };
export const GATE_WIDTH = 1.5;
export const GATE_HEIGHT = 2.3;
export const GATE_THICKNESS = 0.14;
export const VOLUME_DIAMETER = 0.92;
export const PICTURE_WIDTH = 1.05;
export const SCREEN_WIDTH = 1.5;

/** Jusqu'à 1, simple épaisseur ; au-delà, chaque unité ajoute une case (la porte devient un tunnel). */
export const gateDepth = (length: number) =>
  length <= 1 ? GATE_THICKNESS * length : GATE_THICKNESS + (length - 1) * CELL;

export const toWorld = ([x, level, z]: Cell): [number, number, number] => [
  x * CELL,
  level * LEVEL_HEIGHT,
  z * CELL,
];

// ---------- Le damier ----------

/**
 * Damier d'un lieu. Le bord avant est fixe, au pied du point d'arrivée : la profondeur s'étend vers
 * le fond. returnCell : case réservée à la porte de retour ; à l'Accueil, à la porte « Tags ».
 */
export interface Floor {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  levels: number;
  shape: FloorShape;
  returnCell: Cell;
  /** Première rangée où se rangent les portes sans case. */
  gateRow: number;
}

const FRONT_ROW = 4;

function floorOf(grid: Grid): Floor {
  const minX = -Math.floor((grid.width - 1) / 2);
  const minZ = FRONT_ROW - grid.depth + 1;
  return {
    minX,
    maxX: minX + grid.width - 1,
    minZ,
    maxZ: FRONT_ROW,
    levels: grid.levels,
    shape: knownShape(FLOOR_SHAPES, grid.shape),
    returnCell: [minX, 0, minZ],
    gateRow: 0,
  };
}

export function placeFloor(doc: SeuilDocument, place: Place, grid = place.grid): Floor {
  const floor = floorOf(grid);
  const isHome = place.id === doc.homeId;
  if (!isHome) floor.gateRow = Math.max(-6, floor.minZ + 2);
  const chosen = place.returnCell;
  floor.returnCell =
    chosen && inFloor(floor, chosen) ? chosen : backLeftCell(floor, isHome ? cornerTaken(doc, place) : []);
  return floor;
}

/** Colonnes et rangées déjà choisies à l'Accueil : la porte « Tags », venue après, n'en déloge personne. */
const cornerTaken = (doc: SeuilDocument, place: Place) =>
  placementsIn(doc, place.id).flatMap(({ cell }) => (cell ? [cell] : []));

function backLeftCell(floor: Floor, taken: readonly Cell[]): Cell {
  const { minX, maxX, minZ } = floor;
  const columns = Array.from({ length: maxX - minX + 1 }, (_, i) => minX + i).filter((x) =>
    onFloor(floor, x, minZ),
  );
  const free = columns.find((x) => !taken.some(([cx, , cz]) => cx === x && cz === minZ));
  return [free ?? columns[0], 0, minZ];
}

/** Demi-largeur du sol à la rangée z. Triangle : pointe au fond ; hexagone : bords plats devant et au fond. */
function halfWidthAt(floor: Floor, z: number): number {
  const halfWidth = (floor.maxX - floor.minX + 1) / 2;
  const halfDepth = (floor.maxZ - floor.minZ + 1) / 2;
  const t = (z - (floor.minZ + floor.maxZ) / 2) / halfDepth; // −1 au fond, 1 devant
  switch (floor.shape) {
    case 'rectangle':
      return halfWidth;
    case 'circle':
      return halfWidth * Math.sqrt(Math.max(0, 1 - t * t));
    case 'diamond':
      return halfWidth * (1 - Math.abs(t));
    case 'triangle':
      return (halfWidth * (1 + t)) / 2;
    case 'hexagon':
      return halfWidth * (1 - Math.abs(t) / 2);
  }
}

/** La colonne (x, z) fait-elle partie du sol ? Chaque rangée garde au moins ses cases centrales. */
export function onFloor(floor: Floor, x: number, z: number): boolean {
  if (x < floor.minX || x > floor.maxX || z < floor.minZ || z > floor.maxZ) return false;
  if (floor.shape === 'rectangle') return true;
  return Math.abs(x - (floor.minX + floor.maxX) / 2) <= Math.max(halfWidthAt(floor, z), 0.5) + 1e-9;
}

export const inFloor = (floor: Floor, [x, level, z]: Cell) =>
  onFloor(floor, x, z) && level >= 0 && level < floor.levels;

/** Case du sol la plus proche, niveau borné. */
export function clampToFloor(floor: Floor, [x, level, z]: Cell): Cell {
  const bounded: Cell = [
    Math.max(floor.minX, Math.min(floor.maxX, x)),
    Math.max(0, Math.min(floor.levels - 1, level)),
    Math.max(floor.minZ, Math.min(floor.maxZ, z)),
  ];
  if (onFloor(floor, bounded[0], bounded[2])) return bounded;
  let best = Infinity;
  for (let cx = floor.minX; cx <= floor.maxX; cx++) {
    for (let cz = floor.minZ; cz <= floor.maxZ; cz++) {
      const distance = (cx - x) ** 2 + (cz - z) ** 2;
      if (distance < best && onFloor(floor, cx, cz)) {
        best = distance;
        bounded[0] = cx;
        bounded[2] = cz;
      }
    }
  }
  return bounded;
}

// ---------- L'emprise ----------

/** Ce que le placement a besoin de savoir d'une présence. */
export interface Body {
  id: Id;
  kind: 'gate' | 'item' | 'block';
  cell?: Cell;
  /** Accroché à un cube : il garde sa position, sans occuper de case. */
  hung?: boolean;
  /** Cube qui cache ce qu'il contient. */
  solid?: boolean;
  size: Size;
  angle: number;
  /** Largeur à taille normale (élément seulement). */
  width: number;
}

/** Cases recouvertes autour de la sienne : colonnes de part et d'autre, niveaux de low à high. */
interface Footprint {
  columns: number;
  rows: number;
  low: number;
  high: number;
  /** Niveau le plus bas où il ne traverse pas le sol. */
  lowestLevel: number;
}

const WIDTHS = { volume: VOLUME_DIAMETER, picture: PICTURE_WIDTH, screen: SCREEN_WIDTH } as const;

export function bodiesIn(doc: SeuilDocument, placeId: Id): Body[] {
  return placementsIn(doc, placeId).map((placement) => {
    const { id, target, angle = 0 } = placement;
    const item = target.kind === 'item' ? doc.items[target.id] : undefined;
    const size = sizeOf(doc, placement);
    if (isBlock(doc, placement))
      return {
        id,
        kind: 'block',
        cell: placement.cell,
        size,
        angle,
        width: 1,
        solid: !isHollow(opacityOf(item), size),
      };
    const display = item && typeOf(item.type)?.display;
    return {
      id,
      kind: target.kind === 'place' ? 'gate' : 'item',
      cell: placement.cell?.map(Math.round) as Cell | undefined,
      hung: placement.mount?.facing !== undefined && !!placement.cell,
      size,
      angle,
      width: WIDTHS[display && display !== 'block' ? display : 'volume'],
    };
  });
}

/** Taille montrée. Un raccourci rompu peut garder les dimensions d'un cube disparu : on les borne. */
export const sizeOf = (doc: SeuilDocument, { target, size }: Placement): Size =>
  (target.kind === 'item' && !doc.items[target.id] ? cleanSize(size) : size) ?? NORMAL_SIZE;

/** Où une présence est montrée, d'après la case que lui donne la disposition. */
export const spotOf = ({ cell: own, mount }: Placement, cell: Cell): Spot =>
  mount && own && sameCell(own, cell) ? { cell, mount } : { cell };

/** Ni un cube ni ce qui y est accroché n'occupent de case : ils sont là où on les a mis. */
const isLoose = ({ kind, hung }: Body) => kind === 'block' || !!hung;
const looseCell = ({ kind, size }: Body, floor: Floor, cell: Cell = [0, 0, 0]): Cell =>
  kind === 'block' ? fitBlock(floor, cell, size) : cell;

/** Cases débordées de part et d'autre du centre (un débord d'environ 0,1 case est toléré). */
const overhang = (cells: number) => Math.max(0, Math.ceil((cells - 1.2) / 2));

/** Niveaux couverts par une porte : son arche, son cadre et son nom au-dessus. */
const gateLevels = (height: number) =>
  Math.max(1, Math.ceil((GATE_HEIGHT * height + 0.8) / LEVEL_HEIGHT - 0.05));

function footprintOf(body: Body, floor: Floor): Footprint {
  const [sx, sy, sz] = body.size;
  const maxColumns = Math.floor((floor.maxX - floor.minX) / 2);
  const maxRows = Math.floor((floor.maxZ - floor.minZ) / 2);
  if (body.kind === 'gate') {
    // Boîte englobante de la porte tournée, vue du dessus.
    const width = (GATE_WIDTH + 0.18) * sx;
    const depth = Math.max(gateDepth(sz), CELL * 0.6);
    const radians = (body.angle * Math.PI) / 180;
    const cos = Math.abs(Math.cos(radians));
    const sin = Math.abs(Math.sin(radians));
    return {
      columns: Math.min(overhang((width * cos + depth * sin) / CELL), maxColumns),
      rows: Math.min(overhang((width * sin + depth * cos) / CELL), maxRows),
      low: 0,
      high: gateLevels(sy) - 1,
      lowestLevel: 0,
    };
  }
  const levels = Math.min(overhang((body.width * sy) / LEVEL_HEIGHT), Math.floor((floor.levels - 1) / 2));
  const belowGround = Math.ceil(((body.width * sy) / 2 - FLOAT_HEIGHT - 0.05) / LEVEL_HEIGHT);
  return {
    columns: Math.min(overhang((body.width * sx) / CELL), maxColumns),
    rows: Math.min(overhang((body.width * sz) / CELL), maxRows),
    low: -levels,
    high: levels,
    lowestLevel: Math.min(floor.levels - 1, Math.max(0, belowGround)),
  };
}

const RETURN_GATE: Footprint = { columns: 0, rows: 0, low: 0, high: gateLevels(1) - 1, lowestLevel: 0 };
/** Cases prises d'un lieu. */
class Occupancy {
  private taken = new Set<string>();
  /** Cubes qui cachent : on ne range rien dedans sans qu'on l'ait demandé. */
  private walls: Block[];

  constructor(
    private floor: Floor,
    bodies: readonly Body[],
  ) {
    this.walls = bodies
      .filter(({ kind, solid }) => kind === 'block' && solid)
      .map((body) => ({
        id: body.id,
        ...boxOf(looseCell(body, floor, body.cell), body.size),
        solid: true,
        flat: true,
      }));
  }

  isHidden = (cell: Cell) => this.walls.length > 0 && isBuried(this.walls, cell);

  /** overflow : autorise les rangées de débordement, derrière le damier. */
  isFree([x, level, z]: Cell, foot: Footprint, overflow = false): boolean {
    const { floor } = this;
    if (level < foot.lowestLevel || level >= floor.levels) return false;
    for (let cx = x - foot.columns; cx <= x + foot.columns; cx++) {
      for (let cz = z - foot.rows; cz <= z + foot.rows; cz++) {
        if (cx < floor.minX || cx > floor.maxX || cz > floor.maxZ) return false;
        if (cz < floor.minZ ? !overflow : !onFloor(floor, cx, cz)) return false;
        for (let l = level + foot.low; l <= level + foot.high; l++)
          if (this.taken.has(`${cx},${l},${cz}`)) return false;
      }
    }
    return true;
  }

  take([x, level, z]: Cell, foot: Footprint): void {
    for (let cx = x - foot.columns; cx <= x + foot.columns; cx++) {
      for (let cz = z - foot.rows; cz <= z + foot.rows; cz++) {
        for (let l = level + foot.low; l <= level + foot.high; l++) this.taken.add(`${cx},${l},${cz}`);
      }
    }
  }

  /** Case libre la plus proche de wanted, même niveau de préférence ; null si le damier est plein. */
  nearestFree(wanted: Cell, foot: Footprint): Cell | null {
    const { floor } = this;
    const from = clampToFloor(floor, wanted);
    if (this.isFree(from, foot)) return from;
    let best: Cell | null = null;
    let bestDistance = Infinity;
    for (let level = 0; level < floor.levels; level++) {
      for (let x = floor.minX; x <= floor.maxX; x++) {
        for (let z = floor.minZ; z <= floor.maxZ; z++) {
          const distance = (x - from[0]) ** 2 + (z - from[2]) ** 2 + 4 * (level - from[1]) ** 2;
          if (distance < bestDistance && this.isFree([x, level, z], foot) && !this.isHidden([x, level, z])) {
            bestDistance = distance;
            best = [x, level, z];
          }
        }
      }
    }
    return best;
  }
}

// ---------- Placement automatique ----------

/** 0, -1, 1, -2, 2… : on remplit depuis le centre. */
const centerOut = (reach: number) =>
  Array.from({ length: 2 * reach + 1 }, (_, i) => (i % 2 ? -(i + 1) / 2 : i / 2));
const reachOf = (floor: Floor) => Math.max(-floor.minX, floor.maxX);

/** Éléments : devant d'abord, au plus près de l'entrée, puis derrière le damier, sans fin. */
function* itemCandidates(floor: Floor): Generator<Cell> {
  const reach = reachOf(floor);
  for (const width of [Math.min(4, reach), reach]) {
    for (let level = 0; level < floor.levels; level++) {
      for (let z = Math.min(2, floor.maxZ); z >= floor.minZ; z--)
        for (const x of centerOut(width)) yield [x, level, z];
    }
  }
  for (let z = floor.minZ - 1; ; z--) {
    for (let level = 0; level < floor.levels; level++) for (const x of centerOut(reach)) yield [x, level, z];
  }
}

/** Portes : au sol, vers le fond, une case sur deux tant qu'il y a de la place. */
function* gateCandidates(floor: Floor): Generator<Cell> {
  const start = floor.gateRow;
  const reach = reachOf(floor);
  for (let z = start; z >= floor.minZ; z -= 2) {
    for (const x of centerOut(Math.min(3, Math.floor(reach / 2)))) yield [2 * x, 0, z];
  }
  for (let z = start; z >= floor.minZ; z--) for (const x of centerOut(reach)) yield [x, 0, z];
  for (let z = start + 1; z <= floor.maxZ; z++) for (const x of centerOut(reach)) yield [x, 0, z];
  for (let z = floor.minZ - 1; ; z--) for (const x of centerOut(reach)) yield [x, 0, z];
}

function occupancyOf(floor: Floor, bodies: readonly Body[]): Occupancy {
  const occupancy = new Occupancy(floor, bodies);
  occupancy.take(floor.returnCell, RETURN_GATE);
  return occupancy;
}

export type Layout = Map<Id, Cell>;

/**
 * Case de chaque présence : la sienne si elle est libre, sinon la première qui convient. Quand le
 * damier est plein, les rangées de débordement prennent la suite : personne ne reste sans place.
 */
export function layOut(bodies: readonly Body[], floor: Floor): Layout {
  const occupancy = occupancyOf(floor, bodies);
  const layout: Layout = new Map();
  for (const body of bodies) if (isLoose(body)) layout.set(body.id, looseCell(body, floor, body.cell));
  const feet = new Map(bodies.map((body) => [body.id, footprintOf(body, floor)]));
  const settle = (body: Body, cell: Cell) => {
    occupancy.take(cell, feet.get(body.id)!);
    layout.set(body.id, cell);
  };
  for (const body of bodies) {
    if (layout.has(body.id)) continue;
    if (body.cell && occupancy.isFree(body.cell, feet.get(body.id)!)) settle(body, body.cell);
  }
  // Une case refusée à une emprise le reste : les présences de même emprise partagent un seul parcours
  // des candidates. Le coût reste linéaire, même pour des milliers d'éléments.
  const searches = new Map<string, Generator<Cell>>();
  for (const kind of ['gate', 'item'] as const) {
    for (const body of bodies) {
      if (body.kind !== kind || layout.has(body.id)) continue;
      const foot = feet.get(body.id)!;
      const key = [kind, ...Object.values(foot)].join();
      const search = searches.get(key) ?? (kind === 'gate' ? gateCandidates(floor) : itemCandidates(floor));
      searches.set(key, search);
      for (let next = search.next(); !next.done; next = search.next()) {
        if (!occupancy.isFree(next.value, foot, true) || occupancy.isHidden(next.value)) continue;
        settle(body, next.value);
        break;
      }
    }
  }
  return layout;
}

/**
 * Pose des présences au plus près des cases voulues, l'une après l'autre. Les autres restent où
 * shown les montre. Une présence sans place libre n'est pas dans le résultat.
 */
export function placeNear(bodies: readonly Body[], floor: Floor, wanted: Layout, shown: Layout): Layout {
  const occupancy = occupancyOf(floor, bodies);
  for (const body of bodies) {
    const cell = shown.get(body.id);
    if (cell && !isLoose(body) && !wanted.has(body.id)) occupancy.take(cell, footprintOf(body, floor));
  }
  const placed: Layout = new Map();
  for (const body of bodies) {
    const target = wanted.get(body.id);
    if (!target) continue;
    if (isLoose(body)) {
      placed.set(body.id, looseCell(body, floor, target));
      continue;
    }
    const foot = footprintOf(body, floor);
    const cell = occupancy.nearestFree(target, foot);
    if (!cell) continue;
    occupancy.take(cell, foot);
    placed.set(body.id, cell);
  }
  return placed;
}

/** Case libre la plus proche de wanted pour la porte de retour. */
export function placeReturnGate(
  bodies: readonly Body[],
  floor: Floor,
  wanted: Cell,
  shown: Layout,
): Cell | null {
  const occupancy = new Occupancy(floor, bodies);
  for (const body of bodies)
    if (!isLoose(body)) occupancy.take(shown.get(body.id)!, footprintOf(body, floor));
  return occupancy.nearestFree(wanted, RETURN_GATE);
}

// ---------- Lieu plein ----------

export interface Overflow {
  count: number;
  rows: number;
}

export function overflowOf(bodies: readonly Body[], floor: Floor): Overflow {
  const overflow: Overflow = { count: 0, rows: 0 };
  const layout = layOut(bodies, floor);
  for (const body of bodies) {
    const [, , z] = layout.get(body.id)!;
    if (isLoose(body) || z >= floor.minZ) continue;
    overflow.count++;
    overflow.rows = Math.max(overflow.rows, floor.minZ - z);
  }
  return overflow;
}

/** Dimensions agrandies (profondeur, puis largeur) jusqu'à ne pas déborder plus que tolerated. */
export function growToFit(
  bodies: readonly Body[],
  grid: Grid,
  floorFor: (grid: Grid) => Floor,
  tolerated: number,
): Grid {
  const grown = { ...grid };
  for (;;) {
    const overflow = overflowOf(bodies, floorFor(grown));
    if (overflow.count <= tolerated) return grown;
    if (grown.depth < GRID_LIMITS.depth[1]) {
      grown.depth = Math.min(GRID_LIMITS.depth[1], grown.depth + Math.max(1, overflow.rows));
    } else if (grown.width < GRID_LIMITS.width[1]) {
      grown.width = Math.min(GRID_LIMITS.width[1], grown.width + 2);
    } else return grown;
  }
}
