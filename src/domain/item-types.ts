// Registre des types d'éléments. Un type est une description, pas du code : ses champs, leur nature
// et la façon de le montrer. Le formulaire, la validation, la recherche et les outils d'un agent s'en
// déduisent. Ajouter un type, c'est ajouter une entrée ici.
//
// Les actions (déplacer, redimensionner, taguer, supprimer…) sont communes à tous les types :
// elles portent sur les présences et les objets, jamais sur un type précis (voir src/commands).

import { cleanImage } from './assets';
import { cleanDate } from './dates';
import { isId, type FieldValue } from './document';
import { FRAME_SHAPES, ITEM_SHAPES } from './geometry';
import { firstLine } from './markdown';
import { clip } from './text';
import { hostOf, normalizeUrl } from './urls';

export type FieldKind =
  | 'url'
  | 'text'
  | 'markdown'
  | 'code'
  | 'number'
  | 'image'
  /** « AAAA-MM-JJ », suivi de « THH:MM » si time le permet. */
  | 'date'
  | 'phone'
  | 'email'
  /** Identifiants d'autres éléments (voir relations.ts). */
  | 'relation';

export interface FieldDefinition {
  key: string;
  kind: FieldKind;
  required?: boolean;
  /** Longueur maximale d'un champ de texte. */
  max?: number;
  /** Bornes d'un nombre. */
  range?: readonly [min: number, max: number];
  /** Une date peut porter une heure. */
  time?: boolean;
  /** Type des éléments liés ; absent : tous. */
  relatesTo?: string;
  /** Relation enregistrée aux deux bouts. */
  symmetric?: boolean;
  /** Rempli par Home S3W, pas par l'utilisateur : absent des formulaires. */
  internal?: boolean;
  /** Fouillé par la recherche. */
  searchable?: boolean;
}

export interface ItemType {
  id: string;
  fields: readonly FieldDefinition[];
  /**
   * volume : objet en relief · picture : image encadrée · screen : écran qui montre un aperçu ·
   * block : volume de décor, sans rien à ouvrir.
   */
  display: 'volume' | 'picture' | 'screen' | 'block';
  /** Son écran montre l'image associée (portrait, affiche…). */
  portrait?: boolean;
  /** Titre à défaut de titre saisi. */
  defaultTitle?: (fields: Record<string, FieldValue>) => string;
}

const hostTitle = (fields: Record<string, FieldValue>) => (fields.url ? hostOf(String(fields.url)) : '');

/** Identifiant d'une fiche venue d'un fichier vCard ou iCalendar : la réimporter ne la double pas. */
const UID: FieldDefinition = { key: 'uid', kind: 'text', internal: true };

/** Tout élément est une fiche : il peut avoir des notes, et être lié à d'autres. */
const COMMON: readonly FieldDefinition[] = [
  { key: 'related', kind: 'relation', symmetric: true },
  { key: 'body', kind: 'markdown', max: 100_000, searchable: true },
];

export const ITEM_TYPES: readonly ItemType[] = [
  {
    id: 'link',
    display: 'volume',
    defaultTitle: hostTitle,
    fields: [
      { key: 'url', kind: 'url', required: true, searchable: true },
      { key: 'visits', kind: 'number', internal: true },
      { key: 'icon', kind: 'image', internal: true },
      { key: 'preview', kind: 'image', internal: true },
      { key: 'fetchedAt', kind: 'number', internal: true },
      ...COMMON,
    ],
  },
  {
    id: 'note',
    display: 'screen',
    defaultTitle: (fields) => firstLine(String(fields.body ?? '')),
    fields: COMMON,
  },
  {
    id: 'photo',
    display: 'picture',
    fields: [{ key: 'source', kind: 'image', required: true }, ...COMMON],
  },
  {
    id: 'feed',
    display: 'screen',
    defaultTitle: hostTitle,
    fields: [{ key: 'url', kind: 'url', required: true, searchable: true }, ...COMMON],
  },
  {
    id: 'embed',
    display: 'screen',
    defaultTitle: hostTitle,
    fields: [
      { key: 'code', kind: 'code', required: true, max: 20_000 },
      { key: 'url', kind: 'url', searchable: true },
      ...COMMON,
    ],
  },
  // Noms de champs de schema.org : Person, Event, Place.
  {
    id: 'contact',
    display: 'screen',
    portrait: true,
    defaultTitle: ({ organization, email, phone }) => String(organization ?? email ?? phone ?? ''),
    fields: [
      { key: 'phone', kind: 'phone', searchable: true },
      { key: 'email', kind: 'email', searchable: true },
      { key: 'organization', kind: 'text', searchable: true },
      { key: 'address', kind: 'text', searchable: true },
      { key: 'birthday', kind: 'date' },
      { key: 'url', kind: 'url', searchable: true },
      UID,
      ...COMMON,
    ],
  },
  {
    id: 'event',
    display: 'screen',
    portrait: true,
    fields: [
      { key: 'start', kind: 'date', time: true },
      { key: 'end', kind: 'date', time: true },
      { key: 'location', kind: 'relation', relatesTo: 'location' },
      { key: 'participants', kind: 'relation', relatesTo: 'contact' },
      { key: 'url', kind: 'url', searchable: true },
      UID,
      ...COMMON,
    ],
  },
  {
    id: 'location',
    display: 'screen',
    portrait: true,
    defaultTitle: ({ address }) => String(address ?? ''),
    fields: [
      { key: 'address', kind: 'text', searchable: true },
      { key: 'latitude', kind: 'number', range: [-90, 90] },
      { key: 'longitude', kind: 'number', range: [-180, 180] },
      { key: 'url', kind: 'url', searchable: true },
      ...COMMON,
    ],
  },
  // Cube de structure (voir blocks.ts). Sans opacité enregistrée, il est opaque.
  {
    id: 'block',
    display: 'block',
    fields: [{ key: 'opacity', kind: 'number', range: [0.1, 1] }, ...COMMON],
  },
];

export const MAX_TITLE = 60;

const byId = new Map(ITEM_TYPES.map((type) => [type.id, type]));
export const typeOf = (id: string): ItemType | undefined => byId.get(id);

/** Formes permises : un volume pour un objet en relief, un contour pour une image ou un écran. */
export const shapesOf = (type: ItemType | undefined): readonly string[] =>
  type?.display === 'picture' || type?.display === 'screen' ? FRAME_SHAPES : ITEM_SHAPES;

/** Chiffres et ponctuation usuelle, éventuel poste compris : « +33 6 12 34 56 78 ». */
const PHONE = /^\+?[\d\s().,/#*-]{2,39}$/;
const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

function cleanField(definition: FieldDefinition, value: unknown): FieldValue | undefined {
  switch (definition.kind) {
    case 'url':
      return normalizeUrl(value) ?? undefined;
    case 'image':
      return cleanImage(value);
    case 'number': {
      const [min, max] = definition.range ?? [-Infinity, Infinity];
      return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
        ? value
        : undefined;
    }
    case 'date':
      return cleanDate(value, definition.time);
    case 'phone':
      return typeof value === 'string' && PHONE.test(value.trim()) ? value.trim() : undefined;
    case 'email':
      return typeof value === 'string' && EMAIL.test(value.trim()) ? value.trim() : undefined;
    case 'relation':
      return Array.isArray(value) && value.length && value.every(isId) ? [...new Set(value)] : undefined;
    default:
      return typeof value === 'string' && value.trim() ? value.slice(0, definition.max ?? 500) : undefined;
  }
}

export type FieldsResult =
  | { ok: true; fields: Record<string, FieldValue> }
  | { ok: false; field: string; reason: 'missing' | 'invalid' };

const isBlank = (value: unknown) =>
  value == null || (typeof value === 'string' && !value.trim()) || (Array.isArray(value) && !value.length);

/**
 * Valide les champs d'un élément d'après son type. strict : une valeur illisible est refusée (saisie,
 * agent) ; sinon elle est écartée (relecture du stockage), sauf si le champ est obligatoire.
 */
export function cleanFields(type: ItemType, source: Record<string, unknown>, strict: boolean): FieldsResult {
  const fields: Record<string, FieldValue> = {};
  for (const definition of type.fields) {
    const raw = source[definition.key];
    const value = cleanField(definition, raw);
    if (value !== undefined) fields[definition.key] = value;
    else if (strict && !isBlank(raw)) return { ok: false, field: definition.key, reason: 'invalid' };
    else if (definition.required) return { ok: false, field: definition.key, reason: 'missing' };
  }
  if (strict) {
    const unknown = Object.keys(source).find((key) => !type.fields.some((field) => field.key === key));
    if (unknown) return { ok: false, field: unknown, reason: 'invalid' };
  }
  return { ok: true, fields };
}

/** Titre saisi, sinon celui que le type déduit des champs (vide si aucun). */
export function titleFor(
  type: ItemType | undefined,
  title: unknown,
  fields: Record<string, FieldValue>,
): string {
  return clip(title, MAX_TITLE) || clip(type?.defaultTitle?.(fields), MAX_TITLE);
}
