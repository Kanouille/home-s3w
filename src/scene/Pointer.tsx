// La souris hors des éléments : case visée, menu du sol, zone de sélection.

import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { Plane, Raycaster, Vector2, Vector3 } from 'three';
import { blocksIn, castOnBlocks, landOn, openCell, positionOf } from '../domain/blocks';
import type { Cell, Id } from '../domain/document';
import {
  bodiesIn,
  CELL,
  clampToFloor,
  FLOAT_HEIGHT,
  GATE_HEIGHT,
  layOut,
  LEVEL_HEIGHT,
  placeFloor,
  sizeOf,
  spotOf,
  toWorld,
} from '../domain/layout';
import { isBlock } from '../domain/placements';
import { t } from '../messages/fr';
import { isSelectable, sceneCells } from '../state/actions';
import { getView } from '../state/document';
import { flash, herePlace, isZoneActive, setSelection, useUi } from '../state/ui';
import { useControls } from './Camera';
import { grabbed, movedSince, rightClick } from './gestures';

/** Case du sol sous un point de l'écran ; fournie par la scène, pour le glisser depuis le panier. */
export const cellAtPoint: { current: (x: number, y: number) => Cell | undefined } = {
  current: () => undefined,
};

const GROUND = new Plane(new Vector3(0, 1, 0), 0);
const hereFloor = () => placeFloor(getView(), getView().places[herePlace()]);
const hereBlocks = () => blocksIn(getView(), herePlace(), hereFloor());
const inCells = ({ x, y, z }: Vector3): Cell => [x / CELL, y / LEVEL_HEIGHT, z / CELL];

export function PointerCells() {
  const camera = useThree((s) => s.camera);
  const canvas = useThree((s) => s.gl.domElement);
  const controls = useControls();

  useEffect(() => {
    const ray = new Raycaster();
    const hit = new Vector3();
    let mouse: { x: number; y: number } | null = null;
    let down: { x: number; y: number } | null = null;
    const cellOf = ({ x, z }: Vector3) =>
      clampToFloor(hereFloor(), [Math.round(x / CELL), 0, Math.round(z / CELL)]);
    const cellAt = (x: number, y: number) => {
      const view = canvas.getBoundingClientRect();
      const point = new Vector2(
        ((x - view.left) / view.width) * 2 - 1,
        1 - ((y - view.top) / view.height) * 2,
      );
      ray.setFromCamera(point, camera);
      const { origin, direction } = ray.ray;
      const blocks = hereBlocks();
      const touched = castOnBlocks(blocks, inCells(origin), inCells(direction));
      const top = touched && landOn(blocks, touched, hereFloor(), false);
      if (top) return top.cell;
      return ray.ray.intersectPlane(GROUND, hit) ? openCell(blocks, hereFloor(), cellOf(hit)) : undefined;
    };
    const aimed = () => (controls ? openCell(hereBlocks(), hereFloor(), cellOf(controls.target)) : undefined);
    cellAtPoint.current = cellAt;
    sceneCells.hovered = () => (mouse ? cellAt(mouse.x, mouse.y) : undefined);
    sceneCells.aimed = aimed;

    const noMenu = (e: Event) => e.preventDefault();
    const onDown = (e: PointerEvent) => {
      if (e.button === 2) down = { x: e.clientX, y: e.clientY };
    };
    const onMove = (e: PointerEvent) => {
      mouse = { x: e.clientX, y: e.clientY };
    };
    const onLeave = () => {
      mouse = null;
    };
    const onUp = (e: PointerEvent) => {
      if (e.button !== 2) return;
      const from = down;
      down = null;
      if (!from || rightClick.claimed === e || e.target !== canvas || movedSince(from, e)) return;
      const at = cellAt(e.clientX, e.clientY) ?? aimed() ?? [0, 0, 0];
      useUi.setState({ contextMenu: { x: e.clientX, y: e.clientY, target: { kind: 'floor', at } } });
    };
    canvas.addEventListener('contextmenu', noMenu);
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerleave', onLeave);
    window.addEventListener('pointerup', onUp);
    return () => {
      cellAtPoint.current = sceneCells.aimed = sceneCells.hovered = () => undefined;
      canvas.removeEventListener('contextmenu', noMenu);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('pointerup', onUp);
    };
  }, [camera, canvas, controls]);
  return null;
}

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Un rectangle tracé depuis le fond sélectionne tout ce qu'il contient : avec l'outil Zone, qui fige la
 * caméra, ou à tout moment avec Ctrl.
 */
export function ZoneSelection() {
  const camera = useThree((s) => s.camera);
  const canvas = useThree((s) => s.gl.domElement);
  const controls = useControls();
  const active = useUi(isZoneActive);

  useEffect(() => {
    if (controls) controls.enabled = !active;
  }, [active, controls]);

  useEffect(() => {
    const outline = document.createElement('div');
    outline.className = 'zone-rect';
    let start: { x: number; y: number } | null = null;
    const boxTo = (from: { x: number; y: number }, e: PointerEvent): Box => ({
      left: Math.min(from.x, e.clientX),
      top: Math.min(from.y, e.clientY),
      right: Math.max(from.x, e.clientX),
      bottom: Math.max(from.y, e.clientY),
    });
    const stop = () => {
      if (!start) return;
      if (controls) controls.enabled = !isZoneActive();
      start = null;
      outline.remove();
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
    const selectInside = (box: Box) => {
      const doc = getView();
      const view = canvas.getBoundingClientRect();
      const inside: Id[] = [];
      for (const [id, cell] of layOut(bodiesIn(doc, herePlace()), hereFloor())) {
        const placement = doc.placements[id];
        const [x, y, z] = toWorld(positionOf(spotOf(placement, cell)));
        const middle = isBlock(doc, placement)
          ? (sizeOf(doc, placement)[1] * LEVEL_HEIGHT) / 2
          : placement.target.kind === 'place'
            ? GATE_HEIGHT / 2
            : FLOAT_HEIGHT;
        const point = new Vector3(x, y + middle, z).project(camera);
        if (Math.abs(point.z) > 1) continue; // derrière la caméra, ou trop loin
        const sx = view.left + ((point.x + 1) / 2) * view.width;
        const sy = view.top + ((1 - point.y) / 2) * view.height;
        if (sx >= box.left && sx <= box.right && sy >= box.top && sy <= box.bottom && isSelectable(id))
          inside.push(id);
      }
      if (!inside.length) return flash(t.done.zoneEmpty);
      setSelection([...new Set([...useUi.getState().selection, ...inside])]);
    };
    const onDown = (e: PointerEvent) => {
      if (!isZoneActive() && !e.ctrlKey && !e.metaKey) return;
      if (e.button !== 0 || e.altKey || e.target !== canvas || grabbed.event === e) return;
      // OrbitControls a déjà reçu l'appui : on le coupe avant qu'il ne décale la vue.
      if (controls) controls.enabled = false;
      start = { x: e.clientX, y: e.clientY };
      document.body.style.cursor = 'crosshair';
      document.body.style.userSelect = 'none';
    };
    const onMove = (e: PointerEvent) => {
      if (!start) return;
      const { left, top, right, bottom } = boxTo(start, e);
      Object.assign(outline.style, {
        left: `${left}px`,
        top: `${top}px`,
        width: `${right - left}px`,
        height: `${bottom - top}px`,
      });
      if (movedSince(start, e)) document.body.append(outline);
    };
    const onUp = (e: PointerEvent) => {
      if (!start || e.button !== 0) return;
      const box = boxTo(start, e);
      const drawn = movedSince(start, e);
      stop();
      if (drawn) selectInside(box);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      stop();
    };
  }, [camera, canvas, controls]);
  return null;
}
