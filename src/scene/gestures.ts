// Gestes à la souris sur ce qui est posé dans la scène : glisser, pivoter, clic droit, survol.

import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Plane, Vector3, type Group } from 'three';
import type { Cell } from '../domain/document';
import { CELL, clampToFloor, LEVEL_HEIGHT, toWorld, type Floor } from '../domain/layout';
import { isZoneActive, useHover, useUi, type Target } from '../state/ui';

type PointerEv = ThreeEvent<PointerEvent>;
type Handlers = Partial<Record<'onPointerDown' | 'onPointerMove' | 'onPointerUp', (e: PointerEv) => void>> & {
  onPointerCancel?: () => void;
};

/** Au-delà de ce déplacement (pixels), un appui n'est plus un clic. */
export const CLICK_SLOP = 6;
export const movedSince = (from: { x: number; y: number }, e: { clientX: number; clientY: number }) =>
  Math.hypot(e.clientX - from.x, e.clientY - from.y) > CLICK_SLOP;

/** Damier du lieu dessiné : borne le glisser. */
export const FloorContext = createContext<Floor | null>(null);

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

type Controls = { enabled: boolean } | null;
const release = (controls: Controls) => {
  if (controls) controls.enabled = !isZoneActive();
  document.body.style.cursor = '';
};
const capture = (e: PointerEv, controls: Controls) => {
  e.stopPropagation();
  grabbed.event = e.nativeEvent;
  (e.target as unknown as Element).setPointerCapture(e.pointerId);
  // OrbitControls a déjà reçu l'appui : on le coupe avant qu'il ne tourne.
  if (controls) controls.enabled = false;
};

const UP = new Vector3(0, 1, 0);
const sameCell = (a: Cell, b: Cell) => a.every((n, i) => n === b[i]);

/**
 * Glisser sur le damier, au même niveau ; avec Maj, ou Page ↑ ↓ pendant l'appui, d'un niveau à l'autre.
 * Un appui sans mouvement ni touche est un clic (onTap). grabY : hauteur où l'objet est saisi.
 */
export function useDrag(
  cell: Cell,
  grabY: number,
  onDrop: (cell: Cell) => void,
  onTap: (e: PointerEv) => void,
) {
  const [live, setLive] = useState<Cell | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const dragging = useRef(false);
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as Controls;
  const floor = useContext(FloorContext)!;
  const tools = useMemo(() => ({ plane: new Plane(), hit: new Vector3(), normal: new Vector3() }), []);
  // Lus par l'écouteur du clavier, qui vit le temps d'un appui.
  const current = useRef<Cell>(cell);
  current.current = live ?? cell;
  const stopKeys = useRef<(() => void) | null>(null);
  useEffect(() => () => stopKeys.current?.(), []);

  const begin = () => {
    dragging.current = true;
    document.body.style.cursor = 'grabbing';
  };
  const end = () => {
    stopKeys.current?.();
    start.current = null;
    dragging.current = false;
    release(controls);
  };
  const listenKeys = () => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'PageUp' && e.key !== 'PageDown') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat && !dragging.current) return;
      const [x, level, z] = current.current;
      begin();
      setLive((current.current = clampToFloor(floor, [x, level + (e.key === 'PageUp' ? 1 : -1), z])));
    };
    window.addEventListener('keydown', onKey, true);
    stopKeys.current = () => {
      window.removeEventListener('keydown', onKey, true);
      stopKeys.current = null;
    };
  };

  const handlers: Handlers = {
    onPointerDown(e) {
      if (e.button !== 0) return;
      capture(e, controls);
      start.current = { x: e.clientX, y: e.clientY };
      stopKeys.current?.();
      listenKeys();
    },
    onPointerMove(e) {
      if (!start.current) return;
      e.stopPropagation();
      if (!dragging.current) {
        if (!movedSince(start.current, e)) return;
        begin();
      }
      const [cx, level, cz] = live ?? cell;
      const [wx, wy, wz] = toWorld([cx, level, cz]);
      const { plane, hit, normal } = tools;
      if (e.shiftKey) {
        normal.set(camera.position.x - wx, 0, camera.position.z - wz).normalize();
        plane.setFromNormalAndCoplanarPoint(normal, hit.set(wx, wy, wz));
        if (!e.ray.intersectPlane(plane, hit)) return;
        setLive(clampToFloor(floor, [cx, Math.round((hit.y - grabY) / LEVEL_HEIGHT), cz]));
      } else {
        plane.set(UP, -(wy + grabY));
        if (!e.ray.intersectPlane(plane, hit)) return;
        setLive(clampToFloor(floor, [Math.round(hit.x / CELL), level, Math.round(hit.z / CELL)]));
      }
    },
    onPointerUp(e) {
      if (!start.current) return;
      e.stopPropagation();
      (e.target as unknown as Element).releasePointerCapture(e.pointerId);
      const moved = dragging.current;
      end();
      if (!moved) return onTap(e);
      if (live && !sameCell(live, cell)) onDrop(live);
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
