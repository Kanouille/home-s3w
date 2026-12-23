// Apparence affichée d'un lieu : ses propres réglages, sinon ceux du chemin parcouru pour y venir.

import type { Id, Look, Mode, SeuilDocument } from './document';
import { NO_DECOR } from './geometry';

export interface ResolvedLook {
  decor: string | null;
  /** 0–359 ; null : neutre. */
  hue: number | null;
  color: string | null;
  tint: boolean;
  /** null : celui du système. */
  mode: Mode | null;
  /** Lieu d'où vient chaque réglage (absent : valeur par défaut). */
  from: Partial<Record<'decor' | 'hue' | 'tint' | 'mode', Id>>;
}

/** Teinte d'une couleur « #rrggbb » ; null pour un gris. */
export function hueOf(color: string): number | null {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const range = max - Math.min(r, g, b);
  if (range < 0.04) return null;
  const sector = max === r ? ((g - b) / range) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return Math.round((sector * 60 + 360) % 360);
}

/** Teinte propre à un lieu qui n'en a pas choisi : stable, tirée de son identifiant. */
export function defaultHue(placeId: Id): number {
  let hash = 0;
  for (const char of placeId) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  return Math.round((hash * 137.508) % 360) % 360;
}

/** trail : lieux traversés, de l'Accueil au lieu affiché. override : apparence en cours de réglage. */
export function resolveLook(
  doc: SeuilDocument,
  trail: readonly Id[],
  override?: { placeId: Id; look: Look },
): ResolvedLook {
  const placeId = trail[trail.length - 1];
  const result: ResolvedLook = {
    decor: null,
    hue: placeId === doc.homeId ? null : defaultHue(placeId),
    color: null,
    tint: false,
    mode: null,
    from: {},
  };
  const { from } = result;
  for (const id of [...trail].reverse()) {
    const look = override?.placeId === id ? override.look : doc.places[id]?.look;
    if (!look) continue;
    if (!from.decor && look.decor) {
      result.decor = look.decor === NO_DECOR ? null : look.decor;
      from.decor = id;
    }
    if (!from.hue && (look.color || look.hue !== undefined)) {
      result.color = look.color ?? null;
      result.hue = look.color ? hueOf(look.color) : look.hue!;
      from.hue = id;
    }
    if (!from.tint && look.tint !== undefined) {
      result.tint = look.tint;
      from.tint = id;
    }
    if (!from.mode && look.mode) {
      result.mode = look.mode;
      from.mode = id;
    }
  }
  result.tint &&= result.color !== null;
  return result;
}
