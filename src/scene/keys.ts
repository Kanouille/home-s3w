// Touches de déplacement, communes aux deux façons de se déplacer.

import { isZoneActive } from '../state/ui';

/** [avancer, se décaler]. Lettres pour claviers AZERTY et QWERTY. */
export const MOVES: Record<string, [number, number]> = {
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

export const isInField = (e: KeyboardEvent) =>
  e.target instanceof Element && !!e.target.closest('input, textarea, select');

/** Touche de déplacement enfoncée ; null si elle sert à autre chose. */
export function moveKey(e: KeyboardEvent): string | null {
  const key = e.key.toLowerCase();
  if (!Object.hasOwn(MOVES, key) || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return null;
  if (isZoneActive() || document.querySelector('dialog[open]')) return null;
  if (isInField(e)) {
    // Depuis la recherche, seules ↑ ↓ déplacent : ← → restent au texte.
    const inSearch = e.target instanceof HTMLInputElement && e.target.type === 'search';
    if (!inSearch || (key !== 'arrowup' && key !== 'arrowdown')) return null;
  }
  return key;
}
