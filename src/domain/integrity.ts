import type { Id, SeuilDocument } from './document';
import { loopingInstances, placesWithin } from './placements';
import { canLink, linkedIds, relationFields } from './relations';
import { ancestorsOf } from './thesaurus';

/** Invariants rompus du document, en clair ; vide si tout va bien. Sert aux tests et au diagnostic. */
export function findProblems(doc: SeuilDocument): string[] {
  const problems: string[] = [];
  const listed = new Map<Id, Id>();
  for (const place of Object.values(doc.places)) {
    for (const id of place.placementIds) {
      if (listed.has(id)) problems.push(`présence ${id} listée deux fois`);
      listed.set(id, place.id);
    }
  }
  const alive = new Set<Id>([doc.homeId]);
  for (const placement of Object.values(doc.placements)) {
    if (listed.get(placement.id) !== placement.placeId) problems.push(`présence ${placement.id} mal rangée`);
    if (placement.kind !== 'instance') continue;
    const table = placement.target.kind === 'item' ? doc.items : doc.places;
    if (!table[placement.target.id]) problems.push(`instance ${placement.id} sans objet`);
    alive.add(placement.target.id);
  }
  for (const id of listed.keys()) if (!doc.placements[id]) problems.push(`présence ${id} inconnue`);
  for (const id of [...Object.keys(doc.items), ...Object.keys(doc.places)]) {
    if (!alive.has(id)) problems.push(`objet ${id} sans présence`);
  }
  if (!doc.places[doc.homeId]) problems.push('Accueil absent');
  else if (!problems.length) {
    for (const { id } of loopingInstances(doc, doc.homeId)) problems.push(`présence ${id} en boucle`);
    const reachable = placesWithin(doc, doc.homeId);
    for (const id of Object.keys(doc.places))
      if (!reachable.has(id)) problems.push(`lieu ${id} inaccessible`);
  }
  for (const object of [...Object.values(doc.items), ...Object.values(doc.places)]) {
    for (const tag of object.tags) if (!doc.terms[tag]) problems.push(`tag ${tag} inconnu sur ${object.id}`);
  }
  for (const item of Object.values(doc.items)) {
    for (const field of relationFields(item.type)) {
      for (const id of linkedIds(item, field.key)) {
        if (!canLink(doc.items, item.id, field, id))
          problems.push(`relation ${field.key} rompue : ${item.id}`);
        else if (field.symmetric && !linkedIds(doc.items[id], field.key).includes(item.id))
          problems.push(`relation ${field.key} non réciproque : ${item.id}`);
      }
    }
  }
  for (const term of Object.values(doc.terms)) {
    if (ancestorsOf(doc.terms, term.id).has(term.id)) problems.push(`terme ${term.label} en boucle`);
    for (const id of term.broader) if (!doc.terms[id]) problems.push(`terme plus large ${id} inconnu`);
    for (const id of term.related) {
      if (!doc.terms[id]?.related.includes(term.id))
        problems.push(`association ${term.label} non réciproque`);
    }
  }
  return problems;
}
