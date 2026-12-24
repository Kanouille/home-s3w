// Relations telles que les saisit une fiche : un élément existant, ou un nom nouveau, dont la fiche
// n'est créée qu'à l'enregistrement.

import type { Id, SeuilDocument } from '../domain/document';
import type { FieldDefinition } from '../domain/item-types';
import { canLink } from '../domain/relations';
import { fold } from '../domain/text';
import { getDoc } from './document';
import type { Execute } from './tags';

/** Identifiant d'élément, ou « new:nom ». */
export type RelationRef = string;

const NEW = 'new:';
export const isNewRelation = (ref: RelationRef) => ref.startsWith(NEW);
export const relationName = (items: SeuilDocument['items'], ref: RelationRef): string | undefined =>
  isNewRelation(ref) ? ref.slice(NEW.length) : items[ref]?.title;

export const linkable = (items: SeuilDocument['items'], field: FieldDefinition, selfId?: Id) =>
  Object.values(items).filter(
    ({ id, type, title }) => (type !== 'block' || title) && canLink(items, selfId, field, id),
  );

/** L'élément de ce nom, sinon une fiche à créer quand le type attendu est connu. */
export function relationFor(
  items: SeuilDocument['items'],
  field: FieldDefinition,
  name: string,
  selfId?: Id,
): RelationRef | undefined {
  const wanted = fold(name);
  const known = linkable(items, field, selfId).find(({ title }) => fold(title) === wanted);
  return known?.id ?? (field.relatesTo ? NEW + name.trim() : undefined);
}

/** Crée les fiches des noms nouveaux dans placeId. À appeler dans une transaction. */
export function createRelated(
  execute: Execute,
  field: FieldDefinition,
  refs: readonly RelationRef[],
  placeId: Id,
  selfId?: Id,
): Id[] {
  return refs.flatMap((ref) => {
    // Un élément lié a pu être supprimé pendant que la fiche était ouverte.
    if (!isNewRelation(ref)) return canLink(getDoc().items, selfId, field, ref) ? [ref] : [];
    const items = [{ type: field.relatesTo!, title: ref.slice(NEW.length), fields: {} }];
    return execute('item.create', { placeId, items }).created.map(({ itemId }) => itemId);
  });
}
