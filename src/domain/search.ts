import type { Id, Item, SeuilDocument, Taggable, TargetRef } from './document';
import { typeOf } from './item-types';
import { fold } from './text';
import { withNarrower } from './thesaurus';

/** Termes visés par une recherche : ceux dont un nom contient le texte, et leurs termes plus précis. */
function matchingTerms(doc: SeuilDocument, query: string): Set<Id> {
  const ids = new Set<Id>();
  for (const term of Object.values(doc.terms)) {
    if (![term.label, ...term.synonyms].some((word) => fold(word).includes(query))) continue;
    for (const id of withNarrower(doc.terms, term.id)) ids.add(id);
  }
  return ids;
}

function itemText(item: Item): string {
  const fields = typeOf(item.type)?.fields ?? [];
  return [
    item.title,
    ...fields.filter((f) => f.searchable).map((f) => String(item.fields[f.key] ?? '')),
  ].join('\n');
}

/**
 * Ce que la recherche éclaire dans la scène : les objets trouvés, et les lieux derrière lesquels il
 * y en a, à toute profondeur.
 */
export function searchHits(doc: SeuilDocument, text: string): { found: Set<Id>; leads: Set<Id> } {
  const found = new Set(search(doc, text).map(({ id }) => id));
  const homes = new Map<Id, Id[]>();
  for (const { target, placeId } of Object.values(doc.placements)) {
    homes.set(target.id, [...(homes.get(target.id) ?? []), placeId]);
  }
  const leads = new Set<Id>();
  for (const id of found) for (const placeId of homes.get(id) ?? []) leads.add(placeId);
  for (const id of leads) for (const placeId of homes.get(id) ?? []) leads.add(placeId);
  return { found, leads };
}

/** Objets qui répondent à la recherche : nom, champs fouillables ou tags. */
export function search(doc: SeuilDocument, text: string): TargetRef[] {
  const query = fold(text);
  if (!query) return [];
  const terms = matchingTerms(doc, query);
  const tagged = (object: Taggable) => object.tags.some((tag) => terms.has(tag));
  return [
    ...Object.values(doc.places)
      .filter((place) => tagged(place) || fold(place.name).includes(query))
      .map(({ id }): TargetRef => ({ kind: 'place', id })),
    ...Object.values(doc.items)
      .filter((item) => tagged(item) || fold(itemText(item)).includes(query))
      .map(({ id }): TargetRef => ({ kind: 'item', id })),
  ];
}
