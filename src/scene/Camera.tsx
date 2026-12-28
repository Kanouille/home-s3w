// La caméra : traversée des portes, trajets vers une position, déplacement au clavier. À pied : Walk.tsx.

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useRef, type MutableRefObject } from 'react';
import { Vector3, type Object3D } from 'three';
import type { OrbitControls } from 'three-stdlib';
import type { Id, Point, Pose as SavedPose } from '../domain/document';
import { positionOf } from '../domain/blocks';
import { bodiesIn, FLOAT_HEIGHT, GATE_HEIGHT, layOut, spotOf, toWorld } from '../domain/layout';
import { REACH, settlePose, startOf } from '../domain/navigation';
import { useReducedMotion } from '../hooks/media';
import {
  cutHovered,
  follow,
  goBack,
  pasteHovered,
  removeHovered,
  selectAll,
  toggleNavigation,
} from '../state/actions';
import { getView } from '../state/document';
import { lastPose, navigationOf, rememberPose, sceneCamera, useNavigation } from '../state/navigation';
import { isZoneActive, openPanel, placeOf, setMode, setSelection, useHover, useUi } from '../state/ui';
import { ENTRY } from './Gate';
import { groundOf } from './ground';
import { isInField, moveKey, MOVES } from './keys';
import type { WalkControls } from './Walk';

/** Ce que les deux façons de se déplacer ont en commun. */
export const useControls = () => useThree((s) => s.controls) as OrbitControls | WalkControls | null;

/** Vol à travers une porte : une demi-seconde, plus selon la longueur du trajet, une seconde au plus. */
const FLIGHT_SECONDS = { min: 0.5, max: 1, perUnit: 0.025 };
/** Trajet dans un même lieu : arrivée sans porte, changement de navigation, retour au départ. */
const GLIDE_SECONDS = 0.9;
const easeInOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const easeOut = (x: number) => 1 - (1 - x) ** 3;
const sameTrail = (a: readonly Id[], b: readonly Id[]) => a.join('/') === b.join('/');

interface Pose {
  eye: Vector3;
  look: Vector3;
}
const toPose = ({ eye, look }: SavedPose): Pose => ({ eye: new Vector3(...eye), look: new Vector3(...look) });

/** Entre deux positions. Le regard tourne par le plus court, au lieu de passer à travers l'œil. */
function between(from: Pose, to: Pose, u: number): Pose {
  if (u >= 1) return { eye: to.eye.clone(), look: to.look.clone() };
  const aim = ({ eye, look }: Pose) => {
    const { x, y, z } = look.clone().sub(eye);
    const length = Math.hypot(x, y, z) || 1;
    return { yaw: Math.atan2(x, z), pitch: Math.asin(y / length), length };
  };
  const a = aim(from);
  const b = aim(to);
  const turn = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
  const yaw = a.yaw + turn * u;
  const pitch = a.pitch + (b.pitch - a.pitch) * u;
  const eye = from.eye.clone().lerp(to.eye, u);
  const look = new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    .multiplyScalar(a.length + (b.length - a.length) * u)
    .add(eye);
  return { eye, look };
}

/** Position de départ d'un lieu, pour la façon dont on s'y déplace. */
function startPose(placeId: Id): Pose {
  const navigation = navigationOf(placeId);
  const ground = groundOf(placeId);
  return toPose(settlePose(startOf(getView().places[placeId], navigation, ground), navigation, ground));
}
/** Où l'on arrive dans un lieu : là où l'on était, sinon à la position de départ. */
function arrivalPose(placeId: Id): Pose {
  const navigation = navigationOf(placeId);
  const last = lastPose(placeId, navigation);
  return last ? toPose(settlePose(last, navigation, groundOf(placeId))) : startPose(placeId);
}

/** Où se trouve une présence du lieu affiché, à hauteur de son centre. */
function placementPoint(id: Id, placeId: Id): Vector3 | null {
  const doc = getView();
  const cell = layOut(bodiesIn(doc, placeId), groundOf(placeId).floor).get(id);
  if (!cell) return null;
  const [x, y, z] = toWorld(positionOf(spotOf(doc.placements[id], cell)));
  return new Vector3(x, y + FLOAT_HEIGHT, z);
}

interface Glide {
  elapsed: number;
  from: Pose;
  to: Pose;
}
/** Deux étapes : jusqu'au plan de la porte, puis, de l'autre côté, jusqu'à la position d'arrivée. */
interface Flight {
  elapsed: number;
  duration: number;
  from: Pose;
  gate: Pose;
  /** Le même point que gate, dans le repère du lieu d'arrivée. */
  entry: Pose;
  goal: Pose;
  before: number;
  after: number;
  crossed: boolean;
}
export interface Travel {
  portal: Object3D;
  trail: Id[];
  flight?: Flight;
}

function planFlight(portal: Object3D, from: Pose, goal: Pose): Flight {
  portal.updateWorldMatrix(true, false);
  // On passe un rien avant le plan de la porte : ouverte, elle couvre alors tout l'écran.
  const height = ((portal.userData.height as number | undefined) ?? GATE_HEIGHT) * 0.45;
  const crossing = new Vector3(0, height, 0.06);
  const beyond = new Vector3(0, height, -5);
  const origin = new Vector3(...ENTRY);
  const gate = { eye: portal.localToWorld(crossing.clone()), look: portal.localToWorld(beyond.clone()) };
  const entry = { eye: crossing.clone().add(origin), look: beyond.clone().add(origin) };
  const before = Math.max(from.eye.distanceTo(gate.eye), 0.01);
  const after = Math.max(entry.eye.distanceTo(goal.eye), 0.01);
  const { min, max, perUnit } = FLIGHT_SECONDS;
  const duration = Math.min(max, min + (before + after) * perUnit);
  return { elapsed: 0, duration, from, gate, entry, goal, before, after, crossed: false };
}

export function CameraRig({ travel }: { travel: MutableRefObject<Travel | null> }) {
  const trail = useUi((s) => s.trail);
  const placeId = placeOf(trail);
  const navigation = useNavigation(placeId);
  const reduced = useReducedMotion();
  const camera = useThree((s) => s.camera);
  const controls = useControls();
  const invalidate = useThree((s) => s.invalidate);
  const glide = useRef<Glide | null>(null);
  /** Point regardé. Gardé ici : les commandes de la caméra changent avec la navigation. */
  const look = useRef(new Vector3());
  /** Le lieu vient d'être atteint par une porte. */
  const arrived = useRef(false);
  // Lieu réellement dessiné : mis à jour dans le même rendu que la scène.
  const drawn = useRef<Id[] | null>(null);

  const path = trail.join('/');
  useLayoutEffect(() => {
    const isNewPlace = !drawn.current || !sameTrail(drawn.current, trail);
    drawn.current = trail;
    if (arrived.current) {
      arrived.current = false;
      return;
    }
    const to = arrivalPose(placeId);
    let from = { eye: camera.position.clone(), look: look.current.clone() };
    if (isNewPlace) {
      // Sans porte, on arrive d'un peu en arrière.
      const back = to.eye.clone().sub(to.look).setY(0).normalize();
      const offset = navigation === 'walk' ? back.multiplyScalar(1.5) : back.multiplyScalar(5).setY(1.5);
      from = { eye: to.eye.clone().add(offset), look: to.look };
    }
    glide.current = { elapsed: 0, from, to };
    invalidate();
  }, [path, navigation]); // eslint-disable-line react-hooks/exhaustive-deps

  // Un trajet demandé avant que les commandes ne soient prêtes attendait cette image.
  useEffect(() => invalidate(), [controls, invalidate]);

  // Dès que la main reprend la caméra, on cesse de la ramener. À pied, le trajet va à son terme.
  useEffect(() => {
    if (!controls || !('addEventListener' in controls)) return;
    const stop = () => {
      glide.current = null;
    };
    controls.addEventListener('start', stop);
    return () => controls.removeEventListener('start', stop);
  }, [controls]);

  useEffect(() => {
    sceneCamera.pose = () => {
      if (travel.current || glide.current) return undefined;
      return { eye: camera.position.toArray() as Point, look: look.current.toArray() as Point };
    };
    sceneCamera.reset = () => {
      if (travel.current) return;
      const from = { eye: camera.position.clone(), look: look.current.clone() };
      glide.current = { elapsed: 0, from, to: startPose(placeOf(useUi.getState().trail)) };
      invalidate();
    };
    return () => {
      sceneCamera.pose = () => undefined;
      sceneCamera.reset = () => {};
    };
  }, [camera, invalidate, travel]);

  // Une présence à montrer : on se tourne vers elle ; d'ensemble, on revient là d'où tout se voit.
  const spotlight = useUi((s) => s.spotlight);
  useEffect(() => {
    const point = spotlight && placementPoint(spotlight, placeId);
    if (!point || travel.current) return;
    const from = { eye: camera.position.clone(), look: look.current.clone() };
    let to = startPose(placeId);
    if (navigation === 'walk') {
      const { eye } = glide.current?.to ?? from;
      to = { eye, look: point.sub(eye).setLength(REACH).add(eye) };
    }
    glide.current = { elapsed: 0, from: glide.current?.from ?? from, to };
    invalidate();
  }, [spotlight]); // eslint-disable-line react-hooks/exhaustive-deps

  function show(pose: Pose) {
    camera.position.copy(pose.eye);
    camera.lookAt(pose.look);
    look.current.copy(pose.look);
    controls!.target.copy(pose.look);
  }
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
    glide.current = null;
    const flight = (travel.current!.flight =
      current.flight ??
      planFlight(
        portal,
        { eye: camera.position.clone(), look: look.current.clone() },
        arrivalPose(placeOf(to)),
      ));
    if (flight.crossed && !sameTrail(useUi.getState().trail, to)) {
      // Lieu supprimé pendant le vol : on s'arrête là.
      arrived.current = false;
      return land();
    }
    // Lieu demandé mais pas encore dessiné : le temps est suspendu devant la porte.
    const waiting = flight.crossed && !sameTrail(drawn.current ?? [], to);
    if (!waiting)
      flight.elapsed = reduced
        ? flight.duration
        : Math.min(flight.duration, flight.elapsed + Math.min(delta, 0.1));
    const distance = easeInOut(flight.elapsed / flight.duration) * (flight.before + flight.after);
    if (distance < flight.before || waiting || !flight.crossed) {
      const u = Math.min(1, distance / flight.before);
      show(between(flight.from, flight.gate, u));
      if (u >= 1 && !flight.crossed) cross(flight, to);
    } else {
      const u = Math.min(1, (distance - flight.before) / flight.after);
      show(between(flight.entry, flight.goal, u));
      if (flight.elapsed >= flight.duration) land();
    }
  }

  useFrame((_, delta) => {
    if (!controls) return;
    if (travel.current) fly(travel.current, delta);
    else if (glide.current) {
      const { from, to } = glide.current;
      glide.current.elapsed += Math.min(delta, 0.1);
      const u = reduced ? 1 : Math.min(1, glide.current.elapsed / GLIDE_SECONDS);
      if (navigation === 'walk') controls.enabled = false;
      show(between(from, to, easeOut(u)));
      if (u >= 1) {
        glide.current = null;
        controls.enabled = !isZoneActive();
      }
    } else {
      look.current.copy(controls.target);
      rememberPose(placeId, navigation, {
        eye: camera.position.toArray() as Point,
        look: look.current.toArray() as Point,
      });
      return;
    }
    invalidate();
  });
  return null;
}

/** Déplacement par appui sur une flèche, en vue d'ensemble. */
const STEP = 0.9;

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
  const isWalking = useNavigation(useUi((s) => placeOf(s.trail))) === 'walk';
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!controls || e.defaultPrevented || document.querySelector('dialog[open]')) return;
      const inField = isInField(e);
      const key = e.key.toLowerCase();
      const modified = e.ctrlKey || e.metaKey;
      if (e.altKey) return;
      if (modified) {
        const action = { x: cutHovered, v: pasteHovered, a: selectAll }[key];
        if (!action || inField || e.shiftKey) return;
        e.preventDefault();
        return action();
      }
      if (!inField) {
        if (key === 'escape') return escape();
        if (key === 'v' && !e.repeat) return toggleNavigation();
        if (key === 'delete' && (useHover.getState().hover || useUi.getState().selection.length))
          return removeHovered();
      }
      if (isWalking) return; // Walk.tsx suit les touches tenues
      const move = moveKey(e);
      if (!move) return;
      e.preventDefault();
      const forward = controls.target.clone().sub(camera.position).setY(0).normalize();
      const side = forward.clone().cross(camera.up).normalize();
      const [ahead, aside] = MOVES[move];
      const step = forward.multiplyScalar(ahead * STEP).add(side.multiplyScalar(aside * STEP));
      camera.position.add(step);
      controls.target.add(step);
      invalidate();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [camera, controls, invalidate, isWalking]);
  return null;
}
