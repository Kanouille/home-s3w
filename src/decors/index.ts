// Décors des lieux. Chacun est une scène three.js construite à la demande pour une teinte, un mode
// clair ou sombre et des dimensions. Leurs noms affichés sont dans src/messages.

import type { Color, Group } from 'three';
import { build, dispose } from './kit';
import cosyWorkshop from './scenes/cosy-workshop';
import zenGarden from './scenes/zen-garden';
import brightStudio from './scenes/bright-studio';
import observatory from './scenes/observatory';
import duskBeach from './scenes/dusk-beach';
import nightOffice from './scenes/night-office';
import mistyForest from './scenes/misty-forest';
import mountainLodge from './scenes/mountain-lodge';
import orbitalStation from './scenes/orbital-station';
import seabed from './scenes/seabed';
import cityRooftop from './scenes/city-rooftop';
import origamiPaper from './scenes/origami-paper';

type Scene = (p: unknown) => unknown;

/** Identifiant enregistré dans les documents → scène. Ne jamais renommer un identifiant existant. */
const SCENES: Record<string, Scene> = {
  'cosy-workshop': cosyWorkshop,
  'zen-garden': zenGarden,
  'bright-studio': brightStudio,
  observatory: observatory,
  'dusk-beach': duskBeach,
  'night-office': nightOffice,
  'misty-forest': mistyForest,
  'mountain-lodge': mountainLodge,
  'orbital-station': orbitalStation,
  seabed: seabed,
  'city-rooftop': cityRooftop,
  'origami-paper': origamiPaper,
};
export const DECOR_IDS = Object.keys(SCENES);

/** Réglages renvoyés par la scène d'un décor. fog : couleur et distances déjà ajustées à la taille du lieu. */
export type DecorCfg = {
  bg?: Color;
  fog?: { color: Color; near: number; far: number };
  grid?: Color;
  gridA?: number;
};
export type BuiltDecor = { group: Group; cfg: DecorCfg };

/**
 * Le brouillard des décors suit la distance de la caméra dans les pages de démonstration ;
 * dans l'extension, la caméra se déplace librement : distances fixes, décalées d'une distance
 * de vue moyenne et agrandies avec le lieu.
 */
const FOG_VIEW = 20;

/**
 * Construit le décor id (null s'il est inconnu) pour une teinte h (0–360 ; custom : teinte choisie
 * ou propre au lieu, comme dans palette()), un mode et un damier de demi-dimensions hw × hd, centré.
 */
export function buildDecor(
  id: string,
  h: number,
  dark: boolean,
  custom: boolean,
  hw: number,
  hd: number,
): BuiltDecor | null {
  if (!Object.hasOwn(SCENES, id)) return null;
  const { group, cfg } = build(SCENES[id], h, dark, custom, hw, hd) as {
    group: Group;
    cfg: Record<string, unknown>;
  };
  const rs = Math.max(1, Math.hypot(hw, hd) / Math.hypot(8, 6.4));
  const fog = cfg.fog as [Color, number, number] | undefined;
  return {
    group,
    cfg: {
      bg: cfg.bg as Color | undefined,
      grid: cfg.grid as Color | undefined,
      gridA: cfg.gridA as number | undefined,
      fog: fog && { color: fog[0], near: fog[1] * rs + FOG_VIEW, far: fog[2] * rs + FOG_VIEW },
    },
  };
}

export const disposeDecor = (d: BuiltDecor) => dispose(d.group);
