// Thésaurus. Un mot, terme préféré ou synonyme, ne désigne jamais qu'un seul terme.

import { newId, type Id, type SeuilDocument, type Term } from '../domain/document';
import { MAX_LABEL } from '../domain/sanitize';
import { clip, fold } from '../domain/text';
import { findTerm, narrowerOf, wouldLoopTerm } from '../domain/thesaurus';
import { command, refuse } from './command';
import { getTerm } from './lookup';
import { s } from './schema';

const idList = s.optional(s.list(s.id(), 0));
const relations = {
  synonyms: s.optional(s.list(s.string(), 0)),
  broader: idList,
  related: idList,
  note: s.optional(s.string()),
};
interface Relations {
  synonyms?: string[];
  broader?: Id[];
  related?: Id[];
  note?: string;
}

function readLabel(doc: SeuilDocument, word: string, own?: Id): string {
  const label = clip(word, MAX_LABEL) || refuse('name-missing');
  const holder = findTerm(doc.terms, label);
  return holder && holder.id !== own ? refuse('term-exists', holder.label) : label;
}

function setSynonyms(doc: SeuilDocument, term: Term, words: string[]) {
  const seen = new Set([fold(term.label)]);
  term.synonyms = words
    .filter((word) => word.trim())
    .map((word) => readLabel(doc, word, term.id))
    .filter((word) => !seen.has(fold(word)) && seen.add(fold(word)));
}

function setBroader(doc: SeuilDocument, term: Term, parents: Id[]) {
  term.broader = [];
  for (const id of new Set(parents)) {
    if (wouldLoopTerm(doc.terms, term.id, getTerm(doc, id).id)) refuse('term-loop', doc.terms[id].label);
    term.broader.push(id);
  }
}

/** L'association vaut dans les deux sens. */
function setRelated(doc: SeuilDocument, term: Term, others: Id[]) {
  const wanted = new Set(others.map((id) => getTerm(doc, id).id).filter((id) => id !== term.id));
  for (const id of term.related)
    if (!wanted.has(id)) doc.terms[id].related = doc.terms[id].related.filter((x) => x !== term.id);
  for (const id of wanted) if (!doc.terms[id].related.includes(term.id)) doc.terms[id].related.push(term.id);
  term.related = [...wanted];
}

function applyRelations(doc: SeuilDocument, term: Term, { synonyms, broader, related, note }: Relations) {
  if (synonyms) setSynonyms(doc, term, synonyms);
  if (broader) setBroader(doc, term, broader);
  if (related) setRelated(doc, term, related);
  if (note === undefined) return;
  if (note.trim()) term.note = clip(note, 1000);
  else delete term.note;
}

/** Remplace un terme par d'autres sur tous les objets qui le portent. */
function retag(doc: SeuilDocument, from: Id, to: Id[]) {
  for (const object of [...Object.values(doc.items), ...Object.values(doc.places)]) {
    if (object.tags.includes(from))
      object.tags = [...new Set(object.tags.flatMap((id) => (id === from ? to : [id])))];
  }
}

export const termCommands = {
  'term.create': command({
    summary: 'Crée un terme du thésaurus, avec ses synonymes, ses termes plus larges et ses termes associés.',
    params: s.object({ label: s.string('terme préféré'), ...relations }),
    run(doc, { label, ...rest }) {
      const id = newId();
      doc.terms[id] = { id, label: readLabel(doc, label), synonyms: [], broader: [], related: [] };
      applyRelations(doc, doc.terms[id], rest);
      return { termId: id };
    },
  }),

  'term.update': command({
    summary:
      'Modifie un terme. Chaque liste donnée remplace la précédente ; une liste absente ne change pas.',
    params: s.object({ id: s.id(), label: s.optional(s.string()), ...relations }),
    run(doc, { id, label, ...rest }) {
      const term = getTerm(doc, id);
      if (label !== undefined) {
        term.label = readLabel(doc, label, id);
        term.synonyms = term.synonyms.filter((word) => fold(word) !== fold(term.label));
      }
      applyRelations(doc, term, rest);
    },
  }),

  'term.merge': command({
    summary:
      'Fusionne un terme dans un autre : ses mots deviennent des synonymes, ses objets et ses termes plus précis suivent.',
    params: s.object({ from: s.id('terme absorbé'), into: s.id('terme gardé') }),
    run(doc, { from, into }) {
      const source = getTerm(doc, from);
      const kept = getTerm(doc, into);
      if (from === into) refuse('term-loop', kept.label);
      const { label, synonyms, related } = source;
      const parents = [...source.broader];
      const children = narrowerOf(doc.terms, from).map((term) => term.id);
      retag(doc, from, [into]);
      setRelated(
        doc,
        kept,
        [...kept.related, ...related].filter((id) => id !== from),
      );
      setRelated(doc, source, []);
      for (const id of children) doc.terms[id].broader = doc.terms[id].broader.filter((x) => x !== from);
      delete doc.terms[from];
      setSynonyms(doc, kept, [...kept.synonyms, label, ...synonyms]);
      // Une relation qui bouclerait entre les deux termes réunis n'a plus de sens : elle est laissée.
      const link = (id: Id, parent: Id) => {
        const term = doc.terms[id];
        if (!term.broader.includes(parent) && !wouldLoopTerm(doc.terms, id, parent))
          term.broader.push(parent);
      };
      for (const id of children) link(id, into);
      for (const parent of parents) link(into, parent);
    },
  }),

  'term.delete': command({
    summary: 'Supprime un terme. Ses termes plus précis remontent d’un cran ; les objets perdent ce tag.',
    params: s.object({ id: s.id() }),
    run(doc, { id }) {
      const term = getTerm(doc, id);
      const parents = [...term.broader];
      setRelated(doc, term, []);
      for (const child of narrowerOf(doc.terms, id)) {
        child.broader = [...new Set(child.broader.flatMap((x) => (x === id ? parents : [x])))];
      }
      retag(doc, id, []);
      delete doc.terms[id];
    },
  }),
};
