// Ce qu'il faut savoir d'une présence pour la dessiner.

import type { Spot } from '../domain/blocks';
import type { Item, Placement, Size } from '../domain/document';

/** Couleur de ce qui attend le second clic de suppression. */
export const DANGER = '#e53935';
export const HELD = '#8a8a8a';
export const SELECTED = '#ffa800';

export interface Entry {
  placement: Placement;
  name: string;
  /** Ligne décrite au survol, sous le nom. */
  detail: string;
  spot: Spot;
  size: Size;
  shape?: string;
  color?: string;
  image?: string;
  /** Raccourci dont l'original n'existe plus. */
  broken: boolean;
  /** Hors de la recherche en cours. */
  dim: boolean;
  /** Au panier. */
  held: boolean;
  /** Dans la sélection. */
  selected: boolean;
  /** Attend le second clic de suppression. */
  armed: boolean;
  /** Ouvert dans le volet, ou montré du doigt. */
  picked: boolean;
}

export interface ItemEntry extends Entry {
  /** Absent : raccourci rompu. */
  item?: Item;
  /** Cube : opacité en cours de réglage. */
  opacity?: number;
  /** Taille selon la fréquence de visite, de 0,7 à 1,2. */
  scale: number;
}
