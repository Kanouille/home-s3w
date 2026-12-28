// Valeurs géométriques du document : bornes, crans et formes permises.

import type { Cell, Grid, Look, Mount, Navigation, Point, Pose, Size } from './document';

/** Côté d'une case et hauteur d'un niveau, en unités de la scène. */
export const CELL = 1.6;
export const LEVEL_HEIGHT = 1.1;
/** Hauteur du centre d'un élément au-dessus de son niveau. */
export const FLOAT_HEIGHT = 1;
/** La même, en niveaux. */
export const CENTER_LEVEL = FLOAT_HEIGHT / LEVEL_HEIGHT;

export const ITEM_SHAPES = [
  'sphere',
  'cube',
  'cylinder',
  'cone',
  'pyramid',
  'diamond',
  'torus',
  'crystal',
] as const;
export const FRAME_SHAPES = ['arch', 'rectangle', 'circle', 'triangle', 'diamond', 'hexagon'] as const;
export const FLOOR_SHAPES = ['rectangle', 'circle', 'diamond', 'triangle', 'hexagon'] as const;
export type ItemShape = (typeof ITEM_SHAPES)[number];
export type FrameShape = (typeof FRAME_SHAPES)[number];
export type FloorShape = (typeof FLOOR_SHAPES)[number];

/** La forme si elle est connue de cette version, sinon la forme par défaut. */
export function knownShape<T extends string>(
  shapes: readonly T[],
  shape: string | undefined,
  fallback = shapes[0],
): T {
  return (shapes as readonly string[]).includes(shape ?? '') ? (shape as T) : fallback;
}

export const SIZE_LIMITS = { min: 0.25, max: 4, step: 0.25 } as const;
export const NORMAL_SIZE: Size = [1, 1, 1];
export const GRID_LIMITS = { width: [5, 41], depth: [5, 60], levels: [1, 12] } as const;
/** Dimensions d'un cube : d'une plaque à tout le plus grand des lieux. */
export const BLOCK_LIMITS = { min: 0.05, width: 41, levels: 12, depth: 60, step: 0.05 } as const;
/** Plus petit écart enregistré : la moitié du pas des dimensions, pour qu'un cube posé contre un autre le touche. */
export const BLOCK_GRAIN = 0.025;
export const NO_DECOR = 'none';
export const NAVIGATIONS = ['overview', 'walk'] as const satisfies readonly Navigation[];

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const isNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

export function cleanCell(value: unknown): Cell | undefined {
  if (!Array.isArray(value) || value.length !== 3) return undefined;
  if (!value.every((n) => Number.isInteger(n) && Math.abs(n) < 100)) return undefined;
  return [value[0], value[1], value[2]];
}

const toGrain = (n: number, grain: number) => Number((Math.round(n / grain) * grain).toFixed(3)) + 0;

/** Position d'un cube : au grain près, et non à la case. */
export function cleanBlockCell(value: unknown): Cell | undefined {
  if (!Array.isArray(value) || value.length !== 3) return undefined;
  if (!value.every((n) => isNumber(n) && Math.abs(n) < 100)) return undefined;
  return value.map((n) => toGrain(n, BLOCK_GRAIN)) as Cell;
}

export function cleanBlockSize(value: unknown): Size | undefined {
  if (!Array.isArray(value) || value.length !== 3 || !value.every(isNumber)) return undefined;
  const { min, width, levels, depth, step } = BLOCK_LIMITS;
  const size = value.map((n, i) => clamp(toGrain(n, step), min, [width, levels, depth][i])) as Size;
  return size.every((n) => n === 1) ? undefined : size;
}

export function cleanMount(value: unknown): Mount | undefined {
  const { offset, facing } = (value ?? {}) as Record<string, unknown>;
  if (!Array.isArray(offset) || offset.length !== 3) return undefined;
  if (!offset.every((n) => isNumber(n) && Math.abs(n) <= 2)) return undefined;
  const mount: Mount = { offset: offset.map((n) => Number(n.toFixed(4)) + 0) as Cell };
  const side = cleanAngle(facing);
  if (side !== undefined) mount.facing = side;
  return mount;
}

function cleanPoint(value: unknown): Point | undefined {
  if (!Array.isArray(value) || value.length !== 3) return undefined;
  if (!value.every((n) => isNumber(n) && Math.abs(n) < 500)) return undefined;
  return value.map((n) => Number(n.toFixed(3)) + 0) as Point;
}

export function cleanPose(value: unknown): Pose | undefined {
  const source = (value ?? {}) as Record<string, unknown>;
  const eye = cleanPoint(source.eye);
  const look = cleanPoint(source.look);
  // Un œil qui se regarde lui-même n'a pas de direction.
  return eye && look && Math.hypot(...eye.map((n, i) => n - look[i])) > 0.01 ? { eye, look } : undefined;
}

export function cleanStarts(value: unknown): Partial<Record<Navigation, Pose>> | undefined {
  const starts: Partial<Record<Navigation, Pose>> = {};
  for (const navigation of NAVIGATIONS) {
    const pose = cleanPose((value as Record<string, unknown> | null | undefined)?.[navigation]);
    if (pose) starts[navigation] = pose;
  }
  return Object.keys(starts).length ? starts : undefined;
}

/** Taille ramenée aux crans permis ; undefined si elle est invalide ou normale. */
export function cleanSize(value: unknown): Size | undefined {
  if (!Array.isArray(value) || value.length !== 3 || !value.every(isNumber)) return undefined;
  const { min, max, step } = SIZE_LIMITS;
  const size = value.map((n) => clamp(Math.round(n / step) * step, min, max)) as Size;
  return size.every((n) => n === 1) ? undefined : size;
}

/** Angle entier ramené à 0–359. */
export function cleanAngle(value: unknown): number | undefined {
  return isNumber(value) ? ((Math.round(value) % 360) + 360) % 360 : undefined;
}

/** Nom de forme ; undefined s'il est invalide. Une forme inconnue est gardée (version plus récente). */
export function cleanShape(value: unknown): string | undefined {
  return typeof value === 'string' && /^[a-z-]{1,24}$/.test(value) ? value : undefined;
}

export function cleanColor(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const color = value.trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(color) ? color : undefined;
}

/** Dimensions bornées ; un champ illisible prend la valeur de fallback. */
export function cleanGrid(value: unknown, fallback: Grid): Grid {
  const source = (value ?? {}) as Record<string, unknown>;
  const read = (key: 'width' | 'depth' | 'levels') => {
    const n = source[key];
    const [min, max] = GRID_LIMITS[key];
    return isNumber(n) ? clamp(Math.round(n), min, max) : fallback[key];
  };
  const grid: Grid = { width: read('width'), depth: read('depth'), levels: read('levels') };
  const shape = cleanShape(source.shape);
  if (shape && shape !== 'rectangle') grid.shape = shape;
  return grid;
}

/** Apparence valide ; undefined si elle est vide. Un décor inconnu est gardé (version plus récente). */
export function cleanLook(value: unknown): Look | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const source = value as Record<string, unknown>;
  const look: Look = {};
  if (typeof source.decor === 'string' && /^[a-z0-9-]{1,40}$/.test(source.decor)) look.decor = source.decor;
  const hue = cleanAngle(source.hue);
  if (hue !== undefined) look.hue = hue;
  const color = cleanColor(source.color);
  if (color) look.color = color;
  if (typeof source.tint === 'boolean') look.tint = source.tint;
  if (source.mode === 'light' || source.mode === 'dark') look.mode = source.mode;
  return Object.keys(look).length ? look : undefined;
}
