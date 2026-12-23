// La caméra : traversée des portes, retour au point d'arrivée, déplacement au clavier.

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useRef, type MutableRefObject } from 'react';
import { Vector3, type Object3D } from 'three';
import type { OrbitControls } from 'three-stdlib';
import type { Id } from '../domain/document';
import { GATE_HEIGHT } from '../domain/layout';
import { useReducedMotion } from '../hooks/media';
import { cutHovered, follow, goBack, pasteHovered, removeHovered, selectAll } from '../state/actions';
import { isZoneActive, openPanel, setMode, setSelection, useHover, useUi } from '../state/ui';
import { ENTRY } from './Gate';

export const SPAWN = new Vector3(0, 4.4, 11.5);
export const SPAWN_LOOK = new Vector3(0, 0.8, -2.5);

export const useControls = () => useThree((s) => s.controls) as OrbitControls | null;

/** Vol à travers une porte : une demi-seconde, plus selon la longueur du trajet, une seconde au plus. */
const FLIGHT_SECONDS = { min: 0.5, max: 1, perUnit: 0.025 };
/** Retour au point d'arrivée après un changement de lieu sans porte : rapidité de l'approche. */
const SETTLE_RATE = 3.2;
const easeInOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const sameTrail = (a: readonly Id[], b: readonly Id[]) => a.join('/') === b.join('/');

interface Pose {
  eye: Vector3;
  look: Vector3;
}
/** Deux étapes : jusqu'au plan de la porte, puis, de l'autre côté, jusqu'au point d'arrivée. */
interface Flight {
  elapsed: number;
  duration: number;
  from: Pose;
  gate: Pose;
  /** Le même point que gate, dans le repère du lieu d'arrivée. */
  entry: Pose;
  before: number;
  after: number;
  crossed: boolean;
}
export interface Travel {
  portal: Object3D;
  trail: Id[];
  flight?: Flight;
}

function planFlight(portal: Object3D, eye: Vector3, look: Vector3): Flight {
  portal.updateWorldMatrix(true, false);
  // On passe un rien avant le plan de la porte : ouverte, elle couvre alors tout l'écran.
  const height = ((portal.userData.height as number | undefined) ?? GATE_HEIGHT) * 0.45;
  const crossing = new Vector3(0, height, 0.06);
  const beyond = new Vector3(0, height, -5);
  const origin = new Vector3(...ENTRY);
  const from = { eye: eye.clone(), look: look.clone() };
  const gate = { eye: portal.localToWorld(crossing.clone()), look: portal.localToWorld(beyond.clone()) };
  const entry = { eye: crossing.clone().add(origin), look: beyond.clone().add(origin) };
  const before = Math.max(from.eye.distanceTo(gate.eye), 0.01);
  const after = Math.max(entry.eye.distanceTo(SPAWN), 0.01);
  const { min, max, perUnit } = FLIGHT_SECONDS;
  const duration = Math.min(max, min + (before + after) * perUnit);
  return { elapsed: 0, duration, from, gate, entry, before, after, crossed: false };
}

export function CameraRig({ travel }: { travel: MutableRefObject<Travel | null> }) {
  const trail = useUi((s) => s.trail);
  const reduced = useReducedMotion();
  const camera = useThree((s) => s.camera);
  const controls = useControls();
  const invalidate = useThree((s) => s.invalidate);
  const settling = useRef(false);
  /** Le lieu vient d'être atteint par une porte. */
  const arrived = useRef(false);
  // Lieu réellement dessiné : mis à jour dans le même rendu que la scène.
  const drawn = useRef(trail);
  useLayoutEffect(() => {
    drawn.current = trail;
  }, [trail]);

  const path = trail.join('/');
  useEffect(() => {
    if (!controls) return;
    if (arrived.current) {
      arrived.current = false;
      return;
    }
    camera.position.copy(SPAWN).add(new Vector3(0, 1.5, 5));
    controls.target.copy(SPAWN_LOOK);
    settling.current = true;
    invalidate();
  }, [path, controls]); // eslint-disable-line react-hooks/exhaustive-deps

  // Dès que la main reprend la caméra, on cesse de la ramener.
  useEffect(() => {
    const stop = () => {
      settling.current = false;
    };
    controls?.addEventListener('start', stop);
    return () => controls?.removeEventListener('start', stop);
  }, [controls]);

  function cross(flight: Flight, to: Id[]) {
    flight.crossed = true;
    arrived.current = true;
    follow(to);
  }
  function land() {
    travel.current = null;
    controls!.enabled = !isZoneActive();
  }

  function fly({ portal, trail: to, ...current }: Travel, delta: number) {
    controls!.enabled = false;
    settling.current = false;
    const flight = (travel.current!.flight =
      current.flight ?? planFlight(portal, camera.position, controls!.target));
    if (flight.crossed && !sameTrail(useUi.getState().trail, to)) {
      // Lieu supprimé pendant le vol : on s'arrête là.
      arrived.current = false;
      return land();
    }
    // Lieu demandé mais pas encore dessiné : le temps est suspendu devant la porte.
    const waiting = flight.crossed && !sameTrail(drawn.current, to);
    if (!waiting)
      flight.elapsed = reduced
        ? flight.duration
        : Math.min(flight.duration, flight.elapsed + Math.min(delta, 0.1));
    const distance = easeInOut(flight.elapsed / flight.duration) * (flight.before + flight.after);
    if (distance < flight.before || waiting || !flight.crossed) {
      const u = Math.min(1, distance / flight.before);
      camera.position.lerpVectors(flight.from.eye, flight.gate.eye, u);
      controls!.target.lerpVectors(flight.from.look, flight.gate.look, u);
      if (u >= 1 && !flight.crossed) cross(flight, to);
    } else {
      const u = Math.min(1, (distance - flight.before) / flight.after);
      camera.position.lerpVectors(flight.entry.eye, SPAWN, u);
      controls!.target.lerpVectors(flight.entry.look, SPAWN_LOOK, u);
      if (flight.elapsed >= flight.duration) land();
    }
  }

  useFrame((_, delta) => {
    if (!controls) return;
    if (travel.current) fly(travel.current, delta);
    else if (settling.current) {
      const k = reduced ? 1 : 1 - Math.exp(-Math.min(delta, 0.1) * SETTLE_RATE);
      camera.position.lerp(SPAWN, k);
      controls.target.lerp(SPAWN_LOOK, k);
      if (camera.position.distanceTo(SPAWN) < 0.01) settling.current = false;
    } else return;
    invalidate();
  });
  return null;
}

/** Déplacement par appui sur une flèche. */
const STEP = 0.9;
/** [avancer, se décaler]. Lettres pour claviers AZERTY et QWERTY. */
const MOVES: Record<string, [number, number]> = {
  arrowup: [1, 0],
  z: [1, 0],
  w: [1, 0],
  arrowdown: [-1, 0],
  s: [-1, 0],
  arrowleft: [0, -1],
  q: [0, -1],
  a: [0, -1],
  arrowright: [0, 1],
  d: [0, 1],
};

/** Échap ferme le volet, sinon vide la sélection, sinon quitte le mode Modifier, sinon revient au lieu précédent. */
function escape() {
  const { panel, mode, selection } = useUi.getState();
  if (panel) openPanel(null);
  else if (selection.length) setSelection([]);
  else if (mode === 'edit') setMode('browse');
  else goBack();
}

export function Keyboard() {
  const camera = useThree((s) => s.camera);
  const controls = useControls();
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!controls || e.defaultPrevented || document.querySelector('dialog[open]')) return;
      const inField = e.target instanceof Element && !!e.target.closest('input, textarea, select');
      const key = e.key.toLowerCase();
      const modified = e.ctrlKey || e.metaKey;
      if (e.altKey) return;
      if (modified) {
        const action = { x: cutHovered, v: pasteHovered, a: selectAll }[key];
        if (!action || inField || e.shiftKey) return;
        e.preventDefault();
        return action();
      }
      if (inField) {
        // Depuis la recherche, seules ↑ ↓ déplacent : ← → restent au texte.
        const inSearch = e.target instanceof HTMLInputElement && e.target.type === 'search';
        if (!inSearch || (key !== 'arrowup' && key !== 'arrowdown')) return;
      } else if (key === 'escape') return escape();
      else if (key === 'delete' && (useHover.getState().hover || useUi.getState().selection.length))
        return removeHovered();
      const move = MOVES[key];
      if (!move || isZoneActive()) return;
      e.preventDefault();
      const forward = controls.target.clone().sub(camera.position).setY(0).normalize();
      const side = forward.clone().cross(camera.up).normalize();
      const step = forward.multiplyScalar(move[0] * STEP).add(side.multiplyScalar(move[1] * STEP));
      camera.position.add(step);
      controls.target.add(step);
      invalidate();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [camera, controls, invalidate]);
  return null;
}
