// Formes des éléments : volume d'un lien, contour d'une porte ou d'une photo.
// La forme se combine aux dimensions : chaque volume tient dans la sphère d'un lien de
// taille normale (diamètre VOLUME_DIAMETER), mise ensuite à l'échelle sur les trois axes comme avant ; chaque
// contour est dessiné dans le rectangle w × h de l'élément.

import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  IcosahedronGeometry,
  OctahedronGeometry,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
} from 'three';
import { FRAME_SHAPES, knownShape, ITEM_SHAPES, type FrameShape, type ItemShape } from '../domain/geometry';
import { VOLUME_DIAMETER } from '../domain/layout';

const R = VOLUME_DIAMETER / 2;

/** Volume d'un lien ; detail : nombre de facettes d'un lien vu de près (sinon : lien lointain, instancié). */
function buildVolume(shape: ItemShape, detail: boolean): BufferGeometry {
  const seg = detail ? 40 : 12;
  switch (shape) {
    case 'cube':
      return new BoxGeometry(R * 1.55, R * 1.55, R * 1.55);
    case 'cylinder':
      return new CylinderGeometry(R * 0.82, R * 0.82, R * 1.75, seg);
    case 'cone':
      return new ConeGeometry(R * 0.9, R * 1.85, seg);
    // Quatre faces, une arête de la base face à la caméra.
    case 'pyramid':
      return new ConeGeometry(R * 1.1, R * 1.75, 4).rotateY(Math.PI / 4);
    case 'diamond':
      return new OctahedronGeometry(R).scale(0.85, 1.1, 0.85);
    // Anneau debout, face à la caméra : la pastille se voit au milieu.
    case 'torus':
      return new TorusGeometry(R * 0.66, R * 0.3, detail ? 20 : 8, detail ? 48 : 18);
    case 'crystal':
      return new IcosahedronGeometry(R, 0);
    default:
      return new SphereGeometry(R, detail ? 40 : 14, detail ? 20 : 8);
  }
}

const NEAR_GEO = new Map<ItemShape, BufferGeometry>();
const FAR_GEO = new Map<ItemShape, BufferGeometry>();

/** Géométrie partagée (jamais libérée : huit formes au plus, deux niveaux de détail). */
export function volumeGeometry(shape: string | undefined, far = false): BufferGeometry {
  const s = knownShape(ITEM_SHAPES, shape);
  const cache = far ? FAR_GEO : NEAR_GEO;
  let g = cache.get(s);
  if (!g) {
    g = buildVolume(s, !far);
    cache.set(s, g);
  }
  return g;
}

/** Volumes à facettes : ombrés face par face, pour que les arêtes se lisent. */
export const isFaceted = (shape: string | undefined) =>
  ['cube', 'pyramid', 'diamond', 'crystal'].includes(knownShape(ITEM_SHAPES, shape));

/** Arche : côtés droits puis demi-ellipse (demi-cercle tant que la porte est plus haute que la moitié de sa largeur). */
function arch(s: Shape, w: number, h: number) {
  const ry = Math.min(w / 2, h);
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h - ry);
  s.absellipse(0, h - ry, w / 2, ry, 0, Math.PI, false, 0);
  s.lineTo(-w / 2, 0);
}

function poly(s: Shape, pts: [number, number][]) {
  s.moveTo(...pts[0]);
  for (const p of pts.slice(1)) s.lineTo(...p);
  s.closePath();
}

/**
 * Contour d'une porte ou d'une photo, posé sur y = 0 et centré en x, dans le rectangle w × h.
 * Les coordonnées de texture d'une ShapeGeometry sont ces coordonnées-là (unités de scène) :
 * l'image d'une porte (useCover) se recadre de la même façon quelle que soit la forme.
 */
export function contour(shape: FrameShape, w: number, h: number): Shape {
  const s = new Shape();
  switch (shape) {
    case 'rectangle':
      poly(s, [
        [-w / 2, 0],
        [w / 2, 0],
        [w / 2, h],
        [-w / 2, h],
      ]);
      break;
    case 'circle':
      s.absellipse(0, h / 2, w / 2, h / 2, 0, Math.PI * 2, false, 0);
      break;
    case 'triangle':
      poly(s, [
        [-w / 2, 0],
        [w / 2, 0],
        [0, h],
      ]);
      break;
    case 'diamond':
      poly(s, [
        [0, 0],
        [w / 2, h / 2],
        [0, h],
        [-w / 2, h / 2],
      ]);
      break;
    case 'hexagon':
      poly(s, [
        [-w / 4, 0],
        [w / 4, 0],
        [w / 2, h / 2],
        [w / 4, h],
        [-w / 4, h],
        [-w / 2, h / 2],
      ]);
      break;
    default:
      arch(s, w, h);
  }
  return s;
}

/**
 * Contour du cadre, marge m autour du contour w × h, et son décalage vertical dy.
 * grounded (porte) : un contour à base plate garde sa base au sol, la marge ne s'ajoute qu'en haut.
 */
function outline(
  shape: FrameShape,
  w: number,
  h: number,
  m: number,
  grounded: boolean,
): { s: Shape; dy: number } {
  switch (shape) {
    case 'triangle':
      return { s: contour(shape, w + 3.4 * m, h + 2.6 * m), dy: -0.6 * m };
    case 'circle':
    case 'diamond':
      return { s: contour(shape, w + 2 * m, h + 2 * m), dy: -m };
    default:
      return grounded
        ? { s: contour(shape, w + 2 * m, h + m), dy: 0 }
        : { s: contour(shape, w + 2 * m, h + 2 * m), dy: -m };
  }
}

/** Forme d'une porte (arche par défaut) ou d'une photo (rectangle par défaut). */
export const gateShape = (s: string | undefined) => knownShape(FRAME_SHAPES, s);
export const pictureShape = (s: string | undefined): FrameShape =>
  (FRAME_SHAPES as readonly string[]).includes(s ?? '') ? (s as FrameShape) : 'rectangle';

/** Surface d'une porte (portail) et son cadre en volume, d'épaisseur depth, derrière elle. */
export function gateGeometries(shape: FrameShape, w: number, h: number, depth: number) {
  const { s, dy } = outline(shape, w, h, 0.09, true);
  return {
    portal: new ShapeGeometry(contour(shape, w, h), 32),
    frame: new ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 32 }).translate(
      0,
      dy,
      -depth - 0.01,
    ),
  };
}

/**
 * Photo de w × h centrée, découpée selon la forme (l'image remplit le rectangle w × h, le contour
 * la recadre), et son cadre d'épaisseur depth, juste derrière.
 */
export function pictureGeometries(shape: FrameShape, w: number, h: number, depth: number) {
  const picture = new ShapeGeometry(contour(shape, w, h), 32);
  const pos = picture.getAttribute('position');
  const uv = picture.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h);
  uv.needsUpdate = true;
  picture.translate(0, -h / 2, 0);
  const m = 0.045;
  const { s, dy } = outline(shape, w, h, m, false);
  const frame = new ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 32 }).translate(
    0,
    dy - h / 2,
    -depth - 0.004,
  );
  return { picture, frame };
}
