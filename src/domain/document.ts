// Le document : tout ce que Home S3W enregistre, sous forme de données simples (JSON).
//
// Quatre tables, reliées par des identifiants stables :
//   items       les éléments (lien, photo, note…) : un type et des champs
//   places      les lieux : un sol, une apparence, des présences
//   placements  les présences : « cet objet est posé ici, à cette taille »
//   terms       les termes du thésaurus, qui servent de tags aux éléments et aux lieux
//
// Une porte n'est pas un objet à part : c'est la présence d'un lieu dans un autre.

export type Id = string;

/** Case du damier : [colonne x, niveau, rangée z]. Entière, sauf pour un cube (voir blocks.ts). */
export type Cell = [number, number, number];
/** Taille en multiples de la taille normale : [largeur, hauteur, profondeur]. */
export type Size = [number, number, number];
/** Dimensions d'un lieu, en cases, et contour de son sol. */
export interface Grid {
  width: number;
  depth: number;
  levels: number;
  shape?: string;
}

/** Point de la scène, en unités de la scène. */
export type Point = [number, number, number];
/** Façon de se déplacer dans un lieu : autour de lui, ou dedans, à pied. */
export type Navigation = 'overview' | 'walk';
/** Position de la vue : où est l'œil, et le point qu'il regarde. */
export interface Pose {
  eye: Point;
  look: Point;
}

export type Mode = 'light' | 'dark';
/** Apparence d'un lieu. Un champ absent est hérité du lieu parent. */
export interface Look {
  decor?: string;
  hue?: number;
  color?: string;
  /** Teinter de la couleur du lieu les éléments qui n'en ont pas. */
  tint?: boolean;
  mode?: Mode;
}

/** Ce que tout objet (élément ou lieu) partage entre toutes ses présences. */
export interface Taggable {
  id: Id;
  /** Couleur « #rrggbb ». */
  color?: string;
  /** Image associée : adresse http(s), ou « asset:… » (voir assets.ts). */
  image?: string;
  /** Identifiants de termes du thésaurus. */
  tags: Id[];
}

export type FieldValue = string | number | boolean | Id[];

/** Élément : son type (voir item-types.ts) dit quels champs il porte. */
export interface Item extends Taggable {
  type: string;
  title: string;
  fields: Record<string, FieldValue>;
}

export interface Place extends Taggable {
  name: string;
  /** Présences posées dans ce lieu, dans l'ordre. */
  placementIds: Id[];
  grid: Grid;
  look?: Look;
  /** Porte de retour (à l'Accueil, porte « Tags ») : case et orientation choisies. */
  returnCell?: Cell;
  returnAngle?: number;
  /** Absente : vue d'ensemble. */
  navigation?: Navigation;
  /** Positions de départ choisies. Absente : celle d'origine (voir navigation.ts). */
  starts?: Partial<Record<Navigation, Pose>>;
}

/** Écart d'un objet à sa case, quand il est posé sur un cube ou accroché à l'un de ses côtés. */
export interface Mount {
  offset: Cell;
  /** Accroché : côté vers lequel il regarde, en degrés. Il n'occupe alors aucune case. */
  facing?: number;
}

export interface TargetRef {
  kind: 'item' | 'place';
  id: Id;
}

/**
 * Présence d'un objet dans un lieu.
 *   instance  l'objet lui-même. Plusieurs instances du même objet sont des alias : toutes se valent,
 *             et l'objet vit tant qu'il lui en reste une.
 *   shortcut  un simple renvoi. Il ne fait pas vivre l'objet ; si celui-ci disparaît, il est rompu.
 */
export interface Placement {
  id: Id;
  placeId: Id;
  target: TargetRef;
  kind: 'instance' | 'shortcut';
  /** Pour un cube, milieu de sa base. */
  cell?: Cell;
  /** Vaut pour la case enregistrée : une présence montrée ailleurs, faute de place, n'en tient pas compte. */
  mount?: Mount;
  /** Pour un cube, ses dimensions : largeur et profondeur en cases, hauteur en niveaux. */
  size?: Size;
  shape?: string;
  /** Orientation d'une porte, en degrés (1 à 359 ; absente : 0). */
  angle?: number;
  /** Raccourci rompu : dernier nom connu de l'objet disparu. */
  lostName?: string;
}

/** Terme du thésaurus (vocabulaire de la norme ISO 25964). */
export interface Term {
  id: Id;
  /** Terme préféré. */
  label: string;
  /** Termes non préférés (« employé pour »). */
  synonyms: string[];
  /** Termes génériques, plus larges. Les spécifiques s'en déduisent. */
  broader: Id[];
  /** Termes associés (relation réciproque). */
  related: Id[];
  /** Note d'application : ce que le terme recouvre. */
  note?: string;
}

export interface HomeDocument {
  format: 'seuil';
  version: 1;
  /** Lieu de départ : l'Accueil. */
  homeId: Id;
  items: Record<Id, Item>;
  places: Record<Id, Place>;
  placements: Record<Id, Placement>;
  terms: Record<Id, Term>;
}

export const DEFAULT_GRID: Grid = { width: 9, depth: 9, levels: 3 };

const ID = /^[A-Za-z0-9_-]{1,64}$/;
/** Noms que portent déjà tous les objets JavaScript : jamais des identifiants. */
const RESERVED = new Set(['__proto__', 'constructor', 'prototype']);
export const isId = (value: unknown): value is Id =>
  typeof value === 'string' && ID.test(value) && !RESERVED.has(value);

export function newId(): Id {
  return crypto.randomUUID().replaceAll('-', '').slice(0, 16);
}

export function newPlace(name: string, id = newId()): Place {
  return { id, name, tags: [], placementIds: [], grid: { ...DEFAULT_GRID } };
}

export function emptyDocument(homeName = 'Accueil'): HomeDocument {
  const home = newPlace(homeName);
  return {
    format: 'seuil',
    version: 1,
    homeId: home.id,
    items: {},
    places: { [home.id]: home },
    placements: {},
    terms: {},
  };
}
