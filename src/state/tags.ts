// Tags tels que les saisit l'interface : un terme du thésaurus, ou un mot nouveau, qui ne devient un
// terme qu'à l'enregistrement.

import type { CommandName, ParamsOf, ValueOf } from '../commands';
import type { Id, SeuilDocument, TargetRef } from '../domain/document';
import { findTerm } from '../domain/thesaurus';
import { getDoc } from './document';

/** Identifiant de terme, ou « new:mot ». */
export type TagRef = string;
export type Execute = <N extends CommandName>(name: N, params: ParamsOf<N>) => ValueOf<N>;

const NEW = 'new:';
export const isNewTag = (ref: TagRef) => ref.startsWith(NEW);
export const tagLabel = (terms: SeuilDocument['terms'], ref: TagRef): string =>
  isNewTag(ref) ? ref.slice(NEW.length) : (terms[ref]?.label ?? '');
/** Le terme que désigne un mot, synonymes compris, sinon un mot nouveau. */
export const tagFor = (terms: SeuilDocument['terms'], word: string): TagRef =>
  findTerm(terms, word)?.id ?? NEW + word.trim();

/** Crée les termes des mots nouveaux. À appeler dans une transaction. */
export const createTags = (execute: Execute, refs: readonly TagRef[]): Id[] =>
  refs.flatMap((ref) => {
    const { terms } = getDoc();
    if (!isNewTag(ref)) return terms[ref] ? [ref] : []; // supprimé pendant que la fiche était ouverte
    const word = ref.slice(NEW.length);
    return [findTerm(terms, word)?.id ?? execute('term.create', { label: word }).termId];
  });

/** Applique à des objets ce qui a changé entre before et refs. À appeler dans une transaction. */
export function saveTags(
  execute: Execute,
  targets: TargetRef[],
  before: readonly Id[],
  refs: readonly TagRef[],
) {
  const add = createTags(
    execute,
    refs.filter((ref) => !before.includes(ref)),
  );
  const remove = before.filter((id) => !refs.includes(id) && getDoc().terms[id]);
  if (add.length || remove.length) execute('object.tag', { targets, add, remove });
}
