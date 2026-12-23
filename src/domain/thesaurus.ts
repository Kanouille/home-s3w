// Thésaurus : le vocabulaire des tags. Hiérarchie à plusieurs parents, synonymes, termes associés.
// Un terme plus précis est aussi un cas de ses termes plus larges : chercher « musique » trouve « jazz ».

import type { Id, SeuilDocument, TargetRef, Term } from './document';
import { fold } from './text';

type Terms = SeuilDocument['terms'];

export const narrowerOf = (terms: Terms, id: Id): Term[] =>
  Object.values(terms).filter((term) => term.broader.includes(id));

export const topTerms = (terms: Terms): Term[] => Object.values(terms).filter((term) => !term.broader.length);

/** id et tous les termes plus précis, à toute profondeur. */
export function withNarrower(terms: Terms, id: Id): Set<Id> {
  const children = new Map<Id, Id[]>();
  for (const term of Object.values(terms)) {
    for (const parent of term.broader) children.set(parent, [...(children.get(parent) ?? []), term.id]);
  }
  const found = new Set<Id>(terms[id] ? [id] : []);
  for (const current of found) for (const child of children.get(current) ?? []) found.add(child);
  return found;
}

/** Tous les termes plus larges de id, à toute hauteur (id exclu). */
export function ancestorsOf(terms: Terms, id: Id): Set<Id> {
  const found = new Set<Id>(terms[id]?.broader ?? []);
  for (const current of found) for (const parent of terms[current]?.broader ?? []) found.add(parent);
  return found;
}

/** Placer id sous parent formerait-il une boucle ? */
export const wouldLoopTerm = (terms: Terms, id: Id, parent: Id) =>
  id === parent || ancestorsOf(terms, parent).has(id);

/** Terme désigné par un mot, terme préféré ou synonyme. */
export function findTerm(terms: Terms, word: string): Term | undefined {
  const wanted = fold(word);
  if (!wanted) return undefined;
  return Object.values(terms).find(
    (term) => fold(term.label) === wanted || term.synonyms.some((s) => fold(s) === wanted),
  );
}

/** Éléments et lieux portant le terme, ou un terme plus précis. */
export function taggedWith(doc: SeuilDocument, termId: Id): TargetRef[] {
  const ids = withNarrower(doc.terms, termId);
  const carries = (object: { tags: Id[] }) => object.tags.some((tag) => ids.has(tag));
  return [
    ...Object.values(doc.places)
      .filter(carries)
      .map(({ id }): TargetRef => ({ kind: 'place', id })),
    ...Object.values(doc.items)
      .filter(carries)
      .map(({ id }): TargetRef => ({ kind: 'item', id })),
  ];
}
