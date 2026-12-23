// Description des paramètres d'une commande. Une même description donne le type TypeScript, la
// validation, et le JSON Schema à fournir à un agent. Volontairement réduit à ce dont on se sert.

import { isId, type Id } from '../domain/document';

export type JsonSchema = Record<string, unknown>;

export class InvalidParams extends Error {
  constructor(
    public path: string,
    public expected: string,
  ) {
    super(`${path || 'params'}: ${expected}`);
  }
}

export interface Schema<T> {
  json: JsonSchema;
  optional?: boolean;
  parse(value: unknown, path: string): T;
}
export type Infer<S> = S extends Schema<infer T> ? T : never;

function check<T>(json: JsonSchema, expected: string, accepts: (value: unknown) => boolean): Schema<T> {
  return {
    json,
    parse(value, path) {
      if (!accepts(value)) throw new InvalidParams(path, expected);
      return value as T;
    },
  };
}

type Shape = Record<string, Schema<unknown>>;
type OptionalKeys<S extends Shape> = { [K in keyof S]: undefined extends Infer<S[K]> ? K : never }[keyof S];
type ObjectOf<S extends Shape> = { [K in Exclude<keyof S, OptionalKeys<S>>]: Infer<S[K]> } & {
  [K in OptionalKeys<S>]?: Infer<S[K]>;
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

export const s = {
  string: (description?: string) =>
    check<string>({ type: 'string', description }, 'texte', (v) => typeof v === 'string'),
  number: (description?: string) =>
    check<number>(
      { type: 'number', description },
      'nombre',
      (v) => typeof v === 'number' && Number.isFinite(v),
    ),
  boolean: () => check<boolean>({ type: 'boolean' }, 'booléen', (v) => typeof v === 'boolean'),
  id: (description?: string) => check<Id>({ type: 'string', description }, 'identifiant', isId),
  oneOf: <const T extends string>(...values: T[]) =>
    check<T>({ enum: values }, values.join(' | '), (v) => values.includes(v as T)),
  /** Trois nombres : une case ou une taille. */
  triple: (description: string) =>
    check<[number, number, number]>(
      { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3, description },
      'trois nombres',
      (v) => Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n)),
    ),
  /** Valeurs libres, validées plus loin (les champs d'un élément le sont d'après son type). */
  record: (description: string) =>
    check<Record<string, unknown>>({ type: 'object', description }, 'objet', isPlainObject),

  list: <T>(item: Schema<T>, min = 1): Schema<T[]> => ({
    json: { type: 'array', items: item.json, minItems: min },
    parse(value, path) {
      if (!Array.isArray(value) || value.length < min)
        throw new InvalidParams(path, `liste d'au moins ${min}`);
      return value.map((entry, i) => item.parse(entry, `${path}[${i}]`));
    },
  }),

  optional: <T>(inner: Schema<T>): Schema<T | undefined> => ({
    json: inner.json,
    optional: true,
    parse: (value, path) => (value === undefined ? undefined : inner.parse(value, path)),
  }),

  /** null efface la valeur ; absent, elle ne change pas. */
  nullable: <T>(inner: Schema<T>): Schema<T | null | undefined> => ({
    json: { anyOf: [inner.json, { type: 'null' }] },
    optional: true,
    parse: (value, path) => (value == null ? (value as null | undefined) : inner.parse(value, path)),
  }),

  object: <S extends Shape>(shape: S): Schema<ObjectOf<S>> => ({
    json: {
      type: 'object',
      properties: Object.fromEntries(Object.entries(shape).map(([key, schema]) => [key, schema.json])),
      required: Object.keys(shape).filter((key) => !shape[key].optional),
      additionalProperties: false,
    },
    parse(value, path) {
      if (!isPlainObject(value)) throw new InvalidParams(path, 'objet');
      const at = (key: string) => (path ? `${path}.${key}` : key);
      // Un paramètre inconnu est une faute de frappe : mieux vaut le dire que l'ignorer.
      for (const key of Object.keys(value))
        if (!Object.hasOwn(shape, key)) throw new InvalidParams(at(key), 'inconnu');
      const parsed: Record<string, unknown> = {};
      for (const [key, schema] of Object.entries(shape)) {
        const result = schema.parse(value[key], at(key));
        if (result !== undefined) parsed[key] = result;
      }
      return parsed as ObjectOf<S>;
    },
  }),
};
