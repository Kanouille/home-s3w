// Se déplacer dans un lieu : positions de départ, et marche à pied parmi les cubes.
//
// Une position (Pose) est en unités de la scène. La marche se mesure en cases et en niveaux, comme les
// cubes : une position au sol est [colonne, niveau sous les pieds, rangée], non entière.

import type { Block } from './blocks';
import type { Cell, Navigation, Place, Point, Pose } from './document';
import { CELL, clampToFloor, LEVEL_HEIGHT, onFloor, type Floor } from './layout';

const EPSILON = 1e-6;

/** Hauteur des yeux d'un visiteur à pied, en unités de la scène. */
export const EYE_HEIGHT = 1.6;
/** Distance du point regardé, à pied. */
export const REACH = 4;
/** Demi-largeur du visiteur, en cases. */
const RADIUS = 0.2;
/** Hauteur du visiteur, en niveaux : un cube suspendu plus bas l'arrête. */
const BODY = 1.7 / LEVEL_HEIGHT;
/** Plus haute marche franchie, en niveaux. */
export const MAX_STEP = 0.5;
/** Longueur d'un pas de calcul, en cases : moins que l'épaisseur du visiteur, pour ne traverser aucun mur. */
const STRIDE = 0.1;

export const OVERVIEW_START: Pose = { eye: [0, 4.4, 11.5], look: [0, 0.8, -2.5] };

export const feetOf = ([x, y, z]: Point): Cell => [x / CELL, (y - EYE_HEIGHT) / LEVEL_HEIGHT, z / CELL];
export const eyeOf = ([x, level, z]: Cell): Point => [x * CELL, level * LEVEL_HEIGHT + EYE_HEIGHT, z * CELL];

// ---------- Marcher ----------

/** Les cubes et le sol du lieu où l'on marche. */
export interface Ground {
  floor: Floor;
  blocks: readonly Block[];
}

const isInside = ({ floor }: Ground, x: number, z: number) => onFloor(floor, Math.round(x), Math.round(z));

/** Cubes au-dessus ou au-dessous du visiteur. Un cube creux se traverse. */
const column = ({ blocks }: Ground, x: number, z: number) =>
  blocks.filter(
    ({ solid, min, max }) =>
      solid &&
      x + RADIUS > min[0] + EPSILON &&
      x - RADIUS < max[0] - EPSILON &&
      z + RADIUS > min[2] + EPSILON &&
      z - RADIUS < max[2] - EPSILON,
  );

const hasRoom = (around: readonly Block[], level: number) =>
  !around.some(({ min, max }) => max[1] > level + EPSILON && min[1] < level + BODY - EPSILON);

/** Où l'on se retrouve en allant en (x, z) depuis un niveau : monté d'une marche, ou descendu. null : bloqué. */
function footing(ground: Ground, x: number, z: number, from: number): Cell | null {
  if (!isInside(ground, x, z)) return null;
  const around = column(ground, x, z);
  const reachable = around.map(({ max }) => max[1]).filter((top) => top <= from + MAX_STEP + EPSILON);
  const level = Math.max(0, ...reachable);
  return hasRoom(around, level) ? [x, level, z] : null;
}

/** Avance de (dx, dz) cases. Contre un obstacle, on glisse le long. */
export function walk(ground: Ground, from: Cell, dx: number, dz: number): Cell {
  const count = Math.ceil(Math.hypot(dx, dz) / STRIDE);
  let at = from;
  for (let i = 0; i < count; i++) {
    const [x, level, z] = at;
    const next =
      footing(ground, x + dx / count, z + dz / count, level) ??
      footing(ground, x + dx / count, z, level) ??
      footing(ground, x, z + dz / count, level);
    if (!next) break;
    at = next;
  }
  return at;
}

/** Appui le plus proche d'une position : dans le lieu, et hors des cubes, qui ont pu bouger. */
export function stand(ground: Ground, [x, level, z]: Cell): Cell {
  if (!isInside(ground, x, z)) [x, , z] = clampToFloor(ground.floor, [Math.round(x), 0, Math.round(z)]);
  const here = footing(ground, x, z, level);
  if (here) return here;
  const around = column(ground, x, z);
  const free = [0, ...around.map(({ max }) => max[1])].filter((top) => hasRoom(around, top));
  // Le dessus du plus haut cube est toujours libre.
  return [x, free.reduce((best, top) => (Math.abs(top - level) < Math.abs(best - level) ? top : best)), z];
}

// ---------- Positions ----------

/** Au bord avant, au milieu, tourné vers le fond ; plus loin si un cube y est posé. */
function walkStart(ground: Ground): Pose {
  const { minX, maxX, minZ, maxZ } = ground.floor;
  const x = (minX + maxX) / 2;
  const front = maxZ + 0.3;
  let feet: Cell | undefined;
  for (let z = front; !feet && z >= minZ; z -= 0.5) {
    if (isInside(ground, x, z) && hasRoom(column(ground, x, z), 0)) feet = [x, 0, z];
  }
  const eye = eyeOf(feet ?? stand(ground, [x, 0, front]));
  return { eye, look: [eye[0], eye[1], eye[2] - REACH] };
}

/** Position de départ d'un lieu : celle qu'on a choisie, sinon celle d'origine. */
export const startOf = (place: Place, navigation: Navigation, ground: Ground): Pose =>
  place.starts?.[navigation] ?? (navigation === 'walk' ? walkStart(ground) : OVERVIEW_START);

/** À pied, remet une position enregistrée sur ses pieds : le lieu a pu changer depuis. */
export function settlePose(pose: Pose, navigation: Navigation, ground: Ground): Pose {
  if (navigation !== 'walk') return pose;
  const eye = eyeOf(stand(ground, feetOf(pose.eye)));
  return { eye, look: pose.look.map((n, i) => n + eye[i] - pose.eye[i]) as Point };
}
