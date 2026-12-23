import type { SeuilDocument } from '../domain/document';
import { searchHits } from '../domain/search';

type Hits = ReturnType<typeof searchHits>;
const last = new WeakMap<SeuilDocument, { query: string; hits: Hits }>();

/** Résultats de la recherche en cours, partagés par la scène et la barre du haut. */
export function hitsFor(doc: SeuilDocument, query: string): Hits {
  const known = last.get(doc);
  if (known?.query === query) return known.hits;
  const hits = searchHits(doc, query);
  last.set(doc, { query, hits });
  return hits;
}
