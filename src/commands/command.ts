// Une commande est la seule façon de modifier le document. Elle porte un nom, des paramètres décrits,
// et rend un résultat. Elle ignore tout de l'écran : menus, raccourcis, souris et agent appellent les mêmes.

import type { SeuilDocument } from '../domain/document';
import type { Schema } from './schema';

/** Motifs de refus. L'interface les traduit (src/messages), un agent les lit tels quels. */
export type RefusalCode =
  | 'unknown-command'
  | 'invalid-params'
  | 'not-found'
  | 'place-inside-itself'
  | 'home-is-permanent'
  | 'place-full'
  | 'gates-only'
  | 'unknown-type'
  | 'field-missing'
  | 'field-invalid'
  | 'name-missing'
  | 'term-exists'
  | 'term-loop';

export class Refusal extends Error {
  constructor(
    public code: RefusalCode,
    /** Ce qui est en cause : un identifiant, un champ, un mot. */
    public subject?: string,
  ) {
    super(subject ? `${code}: ${subject}` : code);
  }
}

export function refuse(code: RefusalCode, subject?: string): never {
  throw new Refusal(code, subject);
}

export interface Command<Params, Value> {
  /** Ce que fait la commande, en une phrase : sert de description d'outil à un agent. */
  summary: string;
  params: Schema<Params>;
  /** Faux : le lieu ne s'agrandit pas de lui-même après la commande (dimensions choisies à la main). */
  growsPlaces?: boolean;
  /** Modifie le brouillon doc, ou refuse. Rien n'est gardé d'une commande refusée. */
  run(doc: SeuilDocument, params: Params): Value;
}

/** N'a d'effet que sur les types : lie ceux des paramètres à leur description. */
export const command = <Params, Value>(definition: Command<Params, Value>) => definition;
