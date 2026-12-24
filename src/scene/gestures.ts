// Gestes à la souris sur ce qui est posé dans la scène : glisser, pivoter, clic droit, survol.

import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Plane, Vector3, type Camera, type Group } from 'three';
import {
  castOnBlocks,
  landOn,
  openCell,
  positionOf,
  restOn,
  sameCell,
  type Block,
  type Spot,
} from '../domain/blocks';
import type { Cell } from '../domain/document';
import { CELL, clampToFloor, LEVEL_HEIGHT, toWorld, type Floor } from '../domain/layout';
import { isZoneActive, useHover, useUi, type Target } from '../state/ui';

export type PointerEv = ThreeEvent<PointerEvent>;
export type Handlers = Partial<
  Record<'onPointerDown' | 'onPointerMove' | 'onPointerUp', (e: PointerEv) => void>
> & {
  onPointerCancel?: () => void;
};

/** Au-delà de ce déplacement (pixels), un appui n'est plus un clic. */
export const CLICK_SLOP = 6;
export const movedSince = (from: { x: number; y: number }, e: { clientX: number; clientY: number }) =>
  Math.hypot(e.clientX - from.x, e.clientY - from.y) > CLICK_SLOP;

/** Damier du lieu dessiné : borne le glisser. */
export const FloorContext = createContext<Floor | null>(null);
const NO_BLOCKS: readonly Block[] = [];
/** Cubes du lieu dessiné : on s'y pose et on s'y accroche. */
export const BlocksContext = createContext(NO_BLOCKS);

/**
 * Clic droit sans glisser : menu contextuel. En glissant, il décale la vue. claimed : relâchement pris
 * par un élément, que le menu du sol ignore.
 */
export const rightClick: { down: { x: number; y: number } | null; claimed: Event | null } = {
  down: null,
  claimed: null,
};
/** Dernier appui gauche pris par un élément : la zone de sélection ne démarre pas dessus. */
export const grabbed: { event: Event | null } = { event: null };

export function openContextMenu(e: PointerEv, target: Target) {
  const { down } = rightClick;
  rightClick.down = null;
  e.stopPropagation();
  if (!down || movedSince(down, e)) return;
  rightClick.claimed = e.nativeEvent;
  useUi.setState({ contextMenu: { x: e.clientX, y: e.clientY, target } });
}

/** Appui du bouton du milieu, qui sert aussi au zoom quand on glisse. */
let middleDown: { x: number; y: number } | null = null;
export const pressMiddle = (e: PointerEv) => {
  middleDown = { x: e.clientX, y: e.clientY };
};
/** Vrai si le bouton du milieu est relâché sans avoir glissé. */
export function isMiddleClick(e: PointerEv): boolean {
  const from = middleDown;
  middleDown = null;
  return e.button === 1 && !!from && !movedSince(from, e);
}

/** Ajoute aux gestes d'un élément le menu contextuel (bouton droit) et le clic du milieu. */
export const withButtons = (handlers: Handlers, target: Target, onMiddle: () => void): Handlers => ({
  ...handlers,
  onPointerDown(e) {
    if (e.button === 1) return pressMiddle(e);
    if (e.button !== 2) return handlers.onPointerDown?.(e);
    e.stopPropagation();
    rightClick.down = { x: e.clientX, y: e.clientY };
  },
  onPointerUp(e) {
    if (e.button === 2) openContextMenu(e, target);
    else if (e.button === 1) {
      e.stopPropagation();
      if (isMiddleClick(e)) onMiddle();
    } else handlers.onPointerUp?.(e);
  },
});

export type Controls = { enabled: boolean } | null;
export const release = (controls: Controls) => {
  if (controls) controls.enabled = !isZoneActive();
  document.body.style.cursor = '';
};
export const capture = (e: PointerEv, controls: Controls) => {
  e.stopPropagation();
  grabbed.event = e.nativeEvent;
  (e.target as unknown as Element).setPointerCapture(e.pointerId);
  // OrbitControls a déjà reçu l'appui : on le coupe avant qu'il ne tourne.
  if (controls) controls.enabled = false;
};

const UP = new Vector3(0, 1, 0);

/** Page ↑ ↓ pendant un appui. first : la touche vient d'être enfoncée, et non répétée. Rend de quoi arrêter. */
export function listenPageKeys(onStep: (step: 1 | -1, first: boolean) => void): () => void {
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'PageUp' && e.key !== 'PageDown') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    onStep(e.key === 'PageUp' ? 1 : -1, !e.repeat);
  };
  window.addEventListener('keydown', onKey, true);
  return () => window.removeEventListener('keydown', onKey, true);
}

/** Point visé dans le plan vertical face à la caméra qui passe par through ; null s'il n'y en a pas. */
export function aimVertically(e: PointerEv, camera: Camera, through: Vector3): Vector3 | null {
  const { x, z } = camera.position;
  const normal = new Vector3(x - through.x, 0, z - through.z).normalize();
  return e.ray.intersectPlane(new Plane().setFromNormalAndCoplanarPoint(normal, through), new Vector3());
}
/** Point visé à une hauteur donnée. */
export const aimLevel = (e: PointerEv, height: number): Vector3 | null =>
  e.ray.intersectPlane(new Plane(UP, -height), new Vector3());

const inCells = ({ x, y, z }: Vector3): Cell => [x / CELL, y / LEVEL_HEIGHT, z / CELL];

/** Ce qu'un objet trouve en chemin : tout cube, le dessus des cubes seulement, ou rien que le sol. */
type Lands = 'anywhere' | 'on-top' | 'on-floor';

interface DragOptions {
  spot: Spot;
  /** Hauteur où l'objet est saisi, au-dessus de son niveau. */
  grabY: number;
  lands: Lands;
  onDrop: (spot: Spot) => void;
  onTap: (e: PointerEv) => void;
}

/**
 * Glisser sur le damier, au même niveau ; avec Maj, ou Page ↑ ↓ pendant l'appui, d'un niveau à l'autre.
 * En chemin, l'objet monte sur les cubes et s'accroche à leurs côtés. Un appui sans mouvement ni touche
 * est un clic (onTap).
 */
export function useDrag({ spot, grabY, lands, onDrop, onTap }: DragOptions) {
  const [live, setLive] = useState<Spot | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const dragging = useRef(false);
  /** Niveau suivi hors des cubes. */
  const base = useRef(0);
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as Controls;
  const floor = useContext(FloorContext)!;
  const surfaces = useContext(BlocksContext);
  const blocks = lands === 'on-floor' ? NO_BLOCKS : surfaces;
  // Lus par l'écouteur du clavier, qui vit le temps d'un appui.
  const current = useRef<Spot>(spot);
  current.current = live ?? spot;
  const stopKeys = useRef<(() => void) | null>(null);
  useEffect(() => () => stopKeys.current?.(), []);

  const show = (cell: Cell) => {
    current.current = { cell, mount: restOn(blocks, cell) };
    setLive(current.current);
  };
  const begin = () => {
    dragging.current = true;
    document.body.style.cursor = 'grabbing';
  };
  const end = () => {
    stopKeys.current?.();
    stopKeys.current = null;
    start.current = null;
    dragging.current = false;
    release(controls);
  };
  const toLevel = (level: number) => {
    const [x, , z] = current.current.cell;
    const cell = clampToFloor(floor, [x, level, z]);
    base.current = cell[1];
    show(cell);
  };

  /** Le pied de l'objet suit la souris : c'est lui qui rencontre un cube, ou le niveau suivi. */
  const follow = (e: PointerEv) => {
    const foot = e.ray.origin.clone().setY(e.ray.origin.y - grabY);
    const ground = base.current * LEVEL_HEIGHT;
    const reach = (ground - foot.y) / e.ray.direction.y;
    const hit = castOnBlocks(blocks, inCells(foot), inCells(e.ray.direction));
    if (hit && (reach <= 0 || hit.distance < reach)) {
      // Contre un côté, c'est le centre de l'objet qui compte.
      if (hit.axis !== 1) hit.point[1] += grabY / LEVEL_HEIGHT;
      const landed = landOn(blocks, hit, floor, lands === 'anywhere');
      if (landed) return setLive(landed);
    }
    const aimed = aimLevel(e, ground + grabY);
    if (!aimed) return;
    const cell = clampToFloor(floor, [Math.round(aimed.x / CELL), base.current, Math.round(aimed.z / CELL)]);
    show(openCell(blocks, floor, cell));
  };

  const handlers: Handlers = {
    onPointerDown(e) {
      if (e.button !== 0) return;
      capture(e, controls);
      start.current = { x: e.clientX, y: e.clientY };
      // Pris sur un cube, il redescend au sol en le quittant.
      base.current = spot.mount ? 0 : spot.cell[1];
      stopKeys.current?.();
      stopKeys.current = listenPageKeys((step, first) => {
        if (!first && !dragging.current) return;
        begin();
        toLevel(current.current.cell[1] + step);
      });
    },
    onPointerMove(e) {
      if (!start.current) return;
      e.stopPropagation();
      if (!dragging.current) {
        if (!movedSince(start.current, e)) return;
        begin();
      }
      if (!e.shiftKey) return follow(e);
      const aimed = aimVertically(e, camera, new Vector3(...toWorld(positionOf(current.current))));
      if (aimed) toLevel(Math.round((aimed.y - grabY) / LEVEL_HEIGHT));
    },
    onPointerUp(e) {
      if (!start.current) return;
      e.stopPropagation();
      (e.target as unknown as Element).releasePointerCapture(e.pointerId);
      const moved = dragging.current;
      end();
      if (!moved) return onTap(e);
      const isSame =
        live && sameCell(positionOf(live), positionOf(spot)) && live.mount?.facing === spot.mount?.facing;
      if (live && !isSame) onDrop(live);
      setLive(null);
    },
    onPointerCancel() {
      end();
      setLive(null);
    },
  };
  return { live, handlers };
}

/** Radians par pixel de déplacement horizontal : un demi-tour pour 310 pixels environ. */
const TURN_PER_PIXEL = 0.01;

/** Alt + glisser : pivote à gauche ou à droite. onTurn reçoit l'angle final en degrés ; absent : interdit. */
export function useRotate(angle: number, onTurn: ((degrees: number) => void) | undefined) {
  const [live, setLive] = useState<number | null>(null);
  const start = useRef<{ x: number; angle: number } | null>(null);
  const controls = useThree((s) => s.controls) as Controls;
  const stop = () => {
    start.current = null;
    release(controls);
    setLive(null);
  };
  /** Chaque geste rend vrai s'il appartient à la rotation : le glisser ne le voit alors pas. */
  return {
    live,
    down(e: PointerEv): boolean {
      if (!onTurn || e.button !== 0 || !e.altKey) return false;
      capture(e, controls);
      start.current = { x: e.clientX, angle };
      document.body.style.cursor = 'ew-resize';
      return true;
    },
    move(e: PointerEv): boolean {
      if (!start.current) return false;
      e.stopPropagation();
      setLive(start.current.angle + (e.clientX - start.current.x) * TURN_PER_PIXEL);
      return true;
    },
    up(e: PointerEv): boolean {
      if (!start.current) return false;
      e.stopPropagation();
      (e.target as unknown as Element).releasePointerCapture(e.pointerId);
      const degrees = live === null ? 0 : Math.round(((live - angle) * 180) / Math.PI);
      if (degrees % 360) onTurn!((live! * 180) / Math.PI);
      stop();
      return true;
    },
    cancel(): boolean {
      if (!start.current) return false;
      stop();
      return true;
    },
  };
}

/** Rejoint doucement sa position. Rendu à la demande : redemande une image tant que ça bouge. */
export function useGlide([x, y, z]: [number, number, number], instant: boolean) {
  const ref = useRef<Group>(null);
  const goal = useMemo(() => new Vector3(), []);
  const first = useRef(true);
  useFrame((state, delta) => {
    const group = ref.current;
    if (!group) return;
    goal.set(x, y, z);
    if (first.current || instant) {
      group.position.copy(goal);
      first.current = false;
    } else if (group.position.distanceTo(goal) >= 0.002) {
      group.position.lerp(goal, 1 - Math.exp(-Math.min(delta, 0.1) * 14));
      state.invalidate();
    }
  });
  return ref;
}

export function showHover(title: string, detail: string, target: Target) {
  if (document.body.style.cursor !== 'grabbing') document.body.style.cursor = 'pointer';
  useHover.setState({ hover: { title, detail, target } });
}
export function hideHover() {
  if (document.body.style.cursor === 'pointer') document.body.style.cursor = '';
  useHover.setState({ hover: null });
}
/** Survol : l'état local (grossir) et la description en bas de l'écran. */
export const hoverHandlers = (title: string, detail: string, target: Target, set: (on: boolean) => void) => ({
  onPointerOver(e: PointerEv) {
    e.stopPropagation();
    set(true);
    showHover(title, detail, target);
  },
  onPointerOut() {
    set(false);
    hideHover();
  },
});
