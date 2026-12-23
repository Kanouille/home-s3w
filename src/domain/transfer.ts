// Extraire un lieu avec tout son contenu, et greffer un document dans un autre.

import { newId, type Id, type SeuilDocument, type Term } from './document';
import { attach, placementsIn, placesWithin } from './placements';
import { repairRelations } from './relations';
import { ancestorsOf, findTerm, wouldLoopTerm } from './thesaurus';

/**
 * Document autonome dont placeId est l'Accueil. Les raccourcis qui en sortent sont laissés de côté,
 * comme les relations vers ce qui reste dehors ; et seuls les termes utilisés (avec leurs termes plus larges) suivent.
 */
export function extractPlace(doc: SeuilDocument, placeId: Id): SeuilDocument {
  const placeIds = placesWithin(doc, placeId);
  const out: SeuilDocument = {
    format: 'seuil',
    version: 1,
    homeId: placeId,
    items: {},
    places: {},
    placements: {},
    terms: {},
  };
  for (const id of placeIds) {
    for (const placement of placementsIn(doc, id)) {
      if (placement.kind !== 'instance') continue;
      if (placement.target.kind === 'item') out.items[placement.target.id] = doc.items[placement.target.id];
    }
  }
  for (const id of placeIds) {
    const kept = placementsIn(doc, id).filter(({ target }) =>
      target.kind === 'item' ? !!out.items[target.id] : placeIds.has(target.id),
    );
    out.places[id] = { ...doc.places[id], placementIds: kept.map((p) => p.id) };
    for (const placement of kept) out.placements[placement.id] = placement;
  }
  const used = new Set(
    [...Object.values(out.places), ...Object.values(out.items)].flatMap((object) => object.tags),
  );
  for (const id of [...used]) for (const parent of ancestorsOf(doc.terms, id)) used.add(parent);
  for (const id of used) {
    const term = doc.terms[id];
    out.terms[id] = { ...term, related: term.related.filter((other) => used.has(other)) };
  }
  const extracted = structuredClone(out);
  repairRelations(extracted.items);
  return extracted;
}

/**
 * Ajoute le contenu de source à doc, sous de nouveaux identifiants, sans rien remplacer. L'Accueil
 * de source devient un lieu ordinaire, encore sans porte. Un terme de même nom est réutilisé.
 * Renvoie l'identifiant de ce lieu.
 */
export function graft(doc: SeuilDocument, source: SeuilDocument): Id {
  const copy = structuredClone(source);
  const renamed = new Map<Id, Id>();
  const rename = (id: Id) => {
    if (!renamed.has(id)) renamed.set(id, newId());
    return renamed.get(id)!;
  };
  graftTerms(doc, Object.values(copy.terms), renamed);
  const tagsOf = (tags: Id[]) => [...new Set(tags.map(rename))];
  for (const item of Object.values(copy.items)) {
    const id = rename(item.id);
    const fields = Object.fromEntries(
      Object.entries(item.fields).map(([key, value]) => [
        key,
        Array.isArray(value) ? value.filter((other) => copy.items[other]).map(rename) : value,
      ]),
    );
    doc.items[id] = { ...item, id, fields, tags: tagsOf(item.tags) };
  }
  for (const place of Object.values(copy.places)) {
    const id = rename(place.id);
    doc.places[id] = { ...place, id, tags: tagsOf(place.tags), placementIds: [] };
  }
  for (const place of Object.values(copy.places)) {
    for (const placementId of place.placementIds) {
      const placement = copy.placements[placementId];
      attach(doc, rename(place.id), {
        ...placement,
        target: { ...placement.target, id: rename(placement.target.id) },
      });
    }
  }
  return rename(source.homeId);
}

function graftTerms(doc: SeuilDocument, terms: Term[], renamed: Map<Id, Id>) {
  const created: Term[] = [];
  for (const term of terms) {
    const known = findTerm(doc.terms, term.label);
    renamed.set(term.id, known?.id ?? newId());
    if (known) continue;
    const id = renamed.get(term.id)!;
    doc.terms[id] = {
      ...term,
      id,
      synonyms: term.synonyms.filter((s) => !findTerm(doc.terms, s)),
      broader: [],
      related: [],
    };
    created.push(term);
  }
  // Les relations ne s'ajoutent qu'aux termes nouveaux : le vocabulaire déjà en place n'est pas modifié.
  for (const term of created) {
    const id = renamed.get(term.id)!;
    for (const parent of term.broader.map((b) => renamed.get(b)!)) {
      if (!wouldLoopTerm(doc.terms, id, parent)) doc.terms[id].broader.push(parent);
    }
    for (const other of term.related.map((r) => renamed.get(r)!)) {
      if (other === id) continue;
      if (!doc.terms[id].related.includes(other)) doc.terms[id].related.push(other);
      if (!doc.terms[other].related.includes(id)) doc.terms[other].related.push(id);
    }
  }
}
