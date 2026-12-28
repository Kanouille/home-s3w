// À pied : la caméra est à hauteur d'yeux. Le clavier fait marcher, glisser tourne la tête, un clic au
// sol y mène. Les règles de la marche (murs, marches) sont dans domain/navigation.ts.

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Raycaster, RingGeometry, Vector2, Vector3, type Mesh, type PerspectiveCamera } from 'three';
import { castOnBlocks } from '../domain/blocks';
import type { Cell } from '../domain/document';
import { CELL, LEVEL_HEIGHT, toWorld } from '../domain/layout';
import { eyeOf, feetOf, REACH, stand, walk } from '../domain/navigation';
import { activeTool, useUi } from '../state/ui';
import { grabbed, movedSince } from './gestures';
import { hereGround } from './ground';
import { moveKey } from './keys';

/** Unités de la scène par seconde. */
const SPEED = 4.2;
const RUN = 2;
/** Radians par seconde, aux flèches ← →. */
const TURN = 1.8;
/** Un geste tourne un peu plus que ce que montre l'écran : un tour complet reste à portée de main. */
const DRAG_GAIN = 1.6;
const MAX_PITCH = 1.4;
/** Rapidité avec laquelle les yeux suivent une marche montée ou descendue. */
const RISE = 12;
/** Unités parcourues par cran de molette (100), et avance au plus en attente. */
const WHEEL_STEP = 0.8;
const MAX_WHEEL = 3;

const MARK = new RingGeometry(0.16, 0.24, 32).rotateX(-Math.PI / 2);

/** Ce que le reste de la scène attend d'une commande de caméra ; OrbitControls a la même forme. */
export class WalkControls {
  enabled = true;
  /** Point regardé, droit devant. */
  readonly target = new Vector3();
}

const clamp = (n: number, limit: number) => Math.max(-limit, Math.min(limit, n));

/** Tourne le regard de radians vers la gauche (yaw) et vers le haut (pitch). */
function turnHead(camera: PerspectiveCamera, target: Vector3, yaw: number, pitch: number) {
  const { x, y, z } = target.clone().sub(camera.position).normalize();
  const heading = Math.atan2(-x, -z) + yaw;
  const slope = clamp(Math.asin(clamp(y, 1)) + pitch, MAX_PITCH);
  const flat = Math.cos(slope);
  target
    .set(-Math.sin(heading) * flat, Math.sin(slope), -Math.cos(heading) * flat)
    .multiplyScalar(REACH)
    .add(camera.position);
  camera.lookAt(target);
}

export function Walk() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const canvas = useThree((s) => s.gl.domElement);
  const invalidate = useThree((s) => s.invalidate);
  const get = useThree((s) => s.get);
  const set = useThree((s) => s.set);
  const controls = useMemo(() => new WalkControls(), []);
  /** Touches de déplacement tenues. */
  const keys = useRef(new Set<string>());
  const running = useRef(false);
  /** Avance demandée à la molette, pas encore parcourue. */
  const wheel = useRef(0);
  /** Endroit cliqué, où l'on se rend. */
  const goal = useRef<Cell | null>(null);
  const mark = useRef<Mesh>(null);

  useEffect(() => {
    set({ controls: controls as never });
    return () => {
      if ((get().controls as unknown) === controls) set({ controls: null });
    };
  }, [controls, get, set]);

  useEffect(() => {
    const held = keys.current;
    const onKeyDown = (e: KeyboardEvent) => {
      running.current = e.shiftKey;
      const key = moveKey(e);
      if (!key) return;
      e.preventDefault();
      held.add(key);
      goal.current = null;
      invalidate();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      running.current = e.shiftKey;
      held.delete(e.key.toLowerCase());
    };
    const letGo = () => held.clear();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', letGo);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', letGo);
    };
  }, [invalidate]);

  useEffect(() => {
    let press: { x: number; y: number; event: PointerEvent; turning: boolean; walks: boolean } | null = null;

    /** Dessus d'un cube, pied d'un mur ou sol sous un point de l'écran. */
    const pointed = (e: PointerEvent): Cell | null => {
      const view = canvas.getBoundingClientRect();
      const ray = new Raycaster();
      ray.setFromCamera(
        new Vector2(
          ((e.clientX - view.left) / view.width) * 2 - 1,
          1 - ((e.clientY - view.top) / view.height) * 2,
        ),
        camera,
      );
      const { origin: o, direction: d } = ray.ray;
      const origin: Cell = [o.x / CELL, o.y / LEVEL_HEIGHT, o.z / CELL];
      const direction: Cell = [d.x / CELL, d.y / LEVEL_HEIGHT, d.z / CELL];
      const floorAt = direction[1] < 0 ? -origin[1] / direction[1] : Infinity;
      const hit = castOnBlocks(hereGround().blocks, origin, direction);
      if (hit && hit.distance < floorAt) return hit.point;
      return floorAt < Infinity
        ? [origin[0] + direction[0] * floorAt, 0, origin[2] + direction[2] * floorAt]
        : null;
    };

    const onDown = (e: PointerEvent) => {
      if ((e.button !== 0 && e.button !== 2) || !e.isPrimary) return;
      const { contextMenu } = useUi.getState();
      const tool = activeTool(useUi.getState());
      press = {
        x: e.clientX,
        y: e.clientY,
        event: e,
        turning: false,
        // Un clic qui ferme un menu, ou qui sert à un outil, ne fait pas marcher.
        walks: e.button === 0 && !contextMenu && !e.ctrlKey && !e.metaKey && (!tool || tool === 'edit'),
      };
    };
    const onMove = (e: PointerEvent) => {
      if (!press || !e.isPrimary) return;
      // Un élément, ou la zone de sélection, a pris le geste.
      if (!controls.enabled) return void (press = null);
      if (!press.turning && !movedSince(press, e)) return;
      if (press.turning) {
        const perPixel = ((camera.fov * Math.PI) / 180 / canvas.clientHeight) * DRAG_GAIN;
        turnHead(camera, controls.target, (e.clientX - press.x) * perPixel, (e.clientY - press.y) * perPixel);
        invalidate();
      }
      press = { ...press, x: e.clientX, y: e.clientY, turning: true };
    };
    const onUp = (e: PointerEvent) => {
      const from = press;
      press = null;
      if (!from || from.turning || !from.walks || !controls.enabled) return;
      if (e.target !== canvas || grabbed.event === from.event) return;
      goal.current = pointed(e);
      invalidate();
    };
    const onCancel = () => {
      press = null;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const pixels = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? e.deltaY * 33 : e.deltaY;
      wheel.current = clamp(wheel.current - (pixels / 100) * WHEEL_STEP, MAX_WHEEL);
      goal.current = null;
      invalidate();
    };
    const { touchAction } = canvas.style;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      canvas.style.touchAction = touchAction;
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [camera, canvas, controls, invalidate]);

  useFrame((_, delta) => {
    if (mark.current) mark.current.visible = !!goal.current;
    if (!controls.enabled) {
      wheel.current = 0;
      return;
    }
    const held = keys.current;
    if (held.size && document.querySelector('dialog[open]')) held.clear();
    const { position } = camera;
    const { target } = controls;
    // Rendu à la demande : après un repos, delta compte tout le temps écoulé.
    const time = Math.min(delta, 0.05);
    const has = (...names: string[]) => Number(names.some((name) => held.has(name)));

    const turn = has('arrowleft') - has('arrowright');
    if (turn) turnHead(camera, target, turn * TURN * time, 0);

    const length = SPEED * (running.current ? RUN : 1) * time;
    const ahead = has('arrowup', 'z', 'w') - has('arrowdown', 's');
    const aside = has('d') - has('q', 'a');
    const forward = target.clone().sub(position).setY(0).normalize();
    const step = new Vector3();
    if (ahead || aside) {
      const side = forward.clone().cross(camera.up);
      step.addScaledVector(forward, ahead).addScaledVector(side, aside).setLength(length);
    } else if (wheel.current) {
      const part = clamp(wheel.current, length * RUN);
      wheel.current -= part;
      step.copy(forward).multiplyScalar(part);
    } else if (goal.current) {
      const [x, , z] = goal.current;
      step.set(x * CELL - position.x, 0, z * CELL - position.z).clampLength(0, length);
    }

    const ground = hereGround();
    // Un cube a pu être posé ici depuis la dernière image.
    const from = stand(ground, feetOf([position.x, position.y, position.z]));
    const to = walk(ground, from, step.x / CELL, step.z / CELL);
    if (goal.current) {
      const [x, , z] = goal.current;
      const left = (at: Cell) => Math.hypot(at[0] - x, at[2] - z);
      // Arrivé, ou arrêté par un obstacle.
      if (left(to) < 0.02 || left(from) - left(to) < (step.length() / CELL) * 0.05) goal.current = null;
    }
    const eye = eyeOf(to);
    const rise = eye[1] - position.y;
    const y = Math.abs(rise) < 0.002 ? eye[1] : position.y + rise * (1 - Math.exp(-time * RISE));
    const moved = new Vector3(eye[0], y, eye[2]).sub(position);
    position.add(moved);
    target.add(moved);
    if (turn || moved.lengthSq() > 1e-10 || goal.current || wheel.current || held.size) invalidate();
    if (mark.current && goal.current) {
      const [x, level, z] = toWorld(goal.current);
      mark.current.position.set(x, level + 0.03, z);
    }
  });

  return (
    <mesh ref={mark} geometry={MARK} visible={false} raycast={() => null}>
      <meshBasicMaterial color="#ffffff" transparent opacity={0.75} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}
