// Dernière position dans chaque lieu, propre à ce navigateur. Hors du document : bouger la tête n'est pas
// une modification à annuler, ni à enregistrer avec tout le reste.

import type { Id, Navigation, Pose } from '../domain/document';
import { cleanPose, NAVIGATIONS } from '../domain/geometry';

const KEY = 'seuil-positions';

/** Ce qu'on retient d'un lieu. navigation : pour un lieu de tag seulement, qui n'est pas enregistré. */
export type Visit = Partial<Record<Navigation, Pose>> & { navigation?: Navigation };
export type Visits = Record<Id, Visit>;

export function readVisits(): Visits {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Record<string, unknown>>;
    return Object.fromEntries(
      Object.entries(stored).map(([id, raw]) => {
        const visit: Visit = raw?.navigation === 'walk' ? { navigation: 'walk' } : {};
        for (const navigation of NAVIGATIONS) {
          const pose = cleanPose(raw?.[navigation]);
          if (pose) visit[navigation] = pose;
        }
        return [id, visit];
      }),
    );
  } catch {
    return {}; // illisible ou inaccessible : on repart des positions de départ
  }
}

/** Ajoute des visites à celles déjà enregistrées, par un autre onglet peut-être. isKnown : le lieu existe encore. */
export function writeVisits(changed: Visits, isKnown: (placeId: Id) => boolean): void {
  const kept = Object.entries({ ...readVisits(), ...changed }).filter(([id]) => isKnown(id));
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(kept)));
  } catch {
    // Sans stockage local, les positions ne durent que le temps de la page.
  }
}
