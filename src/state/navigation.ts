// Comment on se déplace dans chaque lieu, et où l'on y était.

import { create } from 'zustand';
import type { Id, Navigation, Point, Pose } from '../domain/document';
import { isTagPlace } from '../domain/tag-places';
import { readVisits, writeVisits, type Visit, type Visits } from '../storage/position-storage';
import { getView, useView } from './document';

const useVisits = create<Visits>(() => readVisits());

const SAVE_DELAY = 600;
const unsaved = new Set<Id>();
let timer: ReturnType<typeof setTimeout> | undefined;

function save() {
  clearTimeout(timer);
  if (!unsaved.size) return;
  const visits = useVisits.getState();
  const { places } = getView();
  writeVisits(Object.fromEntries([...unsaved].map((id) => [id, visits[id]])), (id) => !!places[id]);
  unsaved.clear();
}
// Fermer la page, ou suivre un lien, n'attend pas le délai.
window.addEventListener('pagehide', save);

function note(placeId: Id, change: Visit) {
  useVisits.setState((visits) => ({ [placeId]: { ...visits[placeId], ...change } }));
  unsaved.add(placeId);
  clearTimeout(timer);
  timer = setTimeout(save, SAVE_DELAY);
}

const isNear = (a: Point, b: Point) => a.every((n, i) => Math.abs(n - b[i]) < 1e-3);

export const lastPose = (placeId: Id, navigation: Navigation): Pose | undefined =>
  useVisits.getState()[placeId]?.[navigation];

export function rememberPose(placeId: Id, navigation: Navigation, pose: Pose) {
  const last = lastPose(placeId, navigation);
  if (!last || !isNear(last.eye, pose.eye) || !isNear(last.look, pose.look))
    note(placeId, { [navigation]: pose });
}

/** Un lieu de tag n'est pas dans le document : sa navigation est retenue avec ses positions. */
export const rememberNavigation = (placeId: Id, navigation: Navigation) => note(placeId, { navigation });

export const navigationOf = (placeId: Id): Navigation =>
  (isTagPlace(placeId) ? useVisits.getState()[placeId] : getView().places[placeId])?.navigation ?? 'overview';

export function useNavigation(placeId: Id): Navigation {
  const visited = useVisits((visits) => visits[placeId]?.navigation);
  const chosen = useView().places[placeId]?.navigation;
  return (isTagPlace(placeId) ? visited : chosen) ?? 'overview';
}

/** La caméra ; fournie par la scène. */
export const sceneCamera: {
  /** Position actuelle ; undefined pendant un trajet. */
  pose: () => Pose | undefined;
  /** Ramène à la position de départ. */
  reset: () => void;
} = { pose: () => undefined, reset: () => {} };
