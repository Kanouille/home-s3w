// Relations entre éléments : des champs dont la valeur est une liste d'identifiants d'éléments.
// Une relation n'est enregistrée que d'un côté (l'événement connaît ses participants) et se lit des
// deux. Seule « related » est réciproque : elle est enregistrée aux deux bouts.

import type { Id, Item, SeuilDocument } from './document';
import { typeOf, type FieldDefinition } from './item-types';

type Items = SeuilDocument['items'];

export const relationFields = (type: string): FieldDefinition[] =>
  typeOf(type)?.fields.filter(({ kind }) => kind === 'relation') ?? [];

export const linkedIds = (item: Item | undefined, key: string): Id[] => {
  const value = item?.fields[key];
  return Array.isArray(value) ? value : [];
};

function setLinks(item: Item, key: string, ids: Id[]) {
  if (ids.length) item.fields[key] = ids;
  else delete item.fields[key];
}

/** Vrai si id peut être au bout de cette relation de item. */
export const canLink = (items: Items, itemId: Id | undefined, field: FieldDefinition, id: Id): boolean =>
  id !== itemId &&
  Object.hasOwn(items, id) &&
  !!typeOf(items[id].type) &&
  (!field.relatesTo || items[id].type === field.relatesTo);

/** Après une modification : reporte à l'autre bout les relations réciproques ajoutées ou retirées. */
export function linkBack(items: Items, item: Item, before: Record<string, Id[]> = {}): void {
  for (const { key, symmetric } of relationFields(item.type)) {
    if (!symmetric) continue;
    const now = linkedIds(item, key);
    for (const id of now) {
      const back = linkedIds(items[id], key);
      if (!back.includes(item.id)) setLinks(items[id], key, [...back, item.id]);
    }
    for (const id of before[key] ?? []) {
      if (now.includes(id) || !items[id]) continue;
      setLinks(
        items[id],
        key,
        linkedIds(items[id], key).filter((other) => other !== item.id),
      );
    }
  }
}

/** Écarte les relations vers ce qui n'existe pas, ou du mauvais type, et rétablit les réciproques. */
export function repairRelations(items: Items): void {
  for (const item of Object.values(items)) {
    for (const field of relationFields(item.type)) {
      const ids = linkedIds(item, field.key);
      const kept = ids.filter((id) => canLink(items, item.id, field, id));
      if (kept.length < ids.length) setLinks(item, field.key, kept);
    }
  }
  for (const item of Object.values(items)) linkBack(items, item);
}

/** Retire des autres éléments les relations vers des éléments supprimés. */
export function forgetItems(items: Items, lost: ReadonlySet<Id>): void {
  for (const item of Object.values(items)) {
    for (const { key } of relationFields(item.type)) {
      const ids = linkedIds(item, key);
      if (ids.some((id) => lost.has(id)))
        setLinks(
          item,
          key,
          ids.filter((id) => !lost.has(id)),
        );
    }
  }
}

export interface Relation {
  /** Champ qui porte la relation. */
  key: string;
  /** Lue depuis l'autre bout : c'est itemId qui la porte. */
  inverse: boolean;
  itemId: Id;
}

const indexes = new WeakMap<Items, Map<Id, Relation[]>>();

/** Relations de chaque élément, dans les deux sens. Calculées une fois par état du document. */
export function relationIndex(items: Items): Map<Id, Relation[]> {
  const known = indexes.get(items);
  if (known) return known;
  const index = new Map<Id, Relation[]>();
  const add = (from: Id, relation: Relation) => {
    const list = index.get(from);
    if (list) list.push(relation);
    else index.set(from, [relation]);
  };
  for (const item of Object.values(items)) {
    for (const { key, symmetric } of relationFields(item.type)) {
      for (const itemId of linkedIds(item, key)) {
        add(item.id, { key, inverse: false, itemId });
        if (!symmetric) add(itemId, { key, inverse: true, itemId: item.id });
      }
    }
  }
  indexes.set(items, index);
  return index;
}

export const relationsOf = (items: Items, id: Id): Relation[] => relationIndex(items).get(id) ?? [];
