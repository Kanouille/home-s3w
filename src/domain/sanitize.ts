// Relecture d'un document venu de l'extérieur (stockage, fichier) : tout est vérifié, ce qui est
// illisible est écarté, et les liens rompus sont réparés. Le résultat respecte findProblems.

import {
  DEFAULT_GRID,
  isId,
  newPlace,
  type FieldValue,
  type Id,
  type Item,
  type Place,
  type Placement,
  type SeuilDocument,
  type Taggable,
  type Term,
} from './document';
import { cleanImage } from './assets';
import {
  cleanAngle,
  cleanBlockCell,
  cleanBlockSize,
  cleanCell,
  cleanColor,
  cleanGrid,
  cleanLook,
  cleanMount,
  cleanShape,
  cleanSize,
  cleanStarts,
} from './geometry';
import { cleanFields, MAX_TITLE, titleFor, typeOf } from './item-types';
import { attach, loopingInstances, placesWithin } from './placements';
import { repairRelations } from './relations';
import { clip, fold } from './text';
import { wouldLoopTerm } from './thesaurus';

type Raw = Record<string, unknown>;

export const MAX_LABEL = 60;

const isRecord = (value: unknown): value is Raw =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const ids = (value: unknown): Id[] => (Array.isArray(value) ? [...new Set(value.filter(isId))] : []);

/** Copie de l'objet sans ses champs undefined : ils n'ont pas à être enregistrés. */
export function compact<T extends object>(object: T): T {
  return Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined)) as T;
}

function table<T>(source: unknown, read: (id: Id, raw: Raw) => T | null): Record<Id, T> {
  const result: Record<Id, T> = {};
  if (!isRecord(source)) return result;
  for (const [id, raw] of Object.entries(source)) {
    const value = isId(id) && isRecord(raw) ? read(id, raw) : null;
    if (value) result[id] = value;
  }
  return result;
}

const readTaggable = (id: Id, raw: Raw, terms: SeuilDocument['terms']): Taggable => ({
  id,
  color: cleanColor(raw.color),
  image: cleanImage(raw.image),
  tags: ids(raw.tags).filter((tag) => Object.hasOwn(terms, tag)),
});

const isFieldValue = (value: unknown): value is FieldValue =>
  ['string', 'number', 'boolean'].includes(typeof value) || (Array.isArray(value) && value.every(isId));

function readItem(id: Id, raw: Raw, terms: SeuilDocument['terms']): Item | null {
  if (typeof raw.type !== 'string' || !/^[a-z][a-z0-9-]{0,39}$/.test(raw.type)) return null;
  const type = typeOf(raw.type);
  const source = isRecord(raw.fields) ? raw.fields : {};
  let fields: Item['fields'];
  if (type) {
    const result = cleanFields(type, source, false);
    if (!result.ok) return null;
    fields = result.fields;
  } else {
    // Type d'une version plus récente : gardé tel quel, il réapparaîtra intact.
    fields = Object.fromEntries(
      Object.entries(source).filter(([key, value]) => isId(key) && isFieldValue(value)),
    ) as Item['fields'];
  }
  return compact({
    ...readTaggable(id, raw, terms),
    type: raw.type,
    title: titleFor(type, raw.title, fields),
    fields,
  });
}

const readPlace = (id: Id, raw: Raw, terms: SeuilDocument['terms']): Place =>
  compact({
    ...readTaggable(id, raw, terms),
    name: clip(raw.name, MAX_TITLE) || 'Sans nom',
    placementIds: ids(raw.placementIds),
    grid: cleanGrid(raw.grid, DEFAULT_GRID),
    look: cleanLook(raw.look),
    returnCell: cleanCell(raw.returnCell),
    returnAngle: cleanAngle(raw.returnAngle),
    navigation: raw.navigation === 'walk' ? 'walk' : undefined,
    starts: cleanStarts(raw.starts),
  });

function readPlacement(id: Id, raw: Raw, items: SeuilDocument['items']): Placement | null {
  const target = isRecord(raw.target) ? raw.target : {};
  if ((target.kind !== 'item' && target.kind !== 'place') || !isId(target.id) || !isId(raw.placeId))
    return null;
  const block = Object.hasOwn(items, target.id) && typeOf(items[target.id].type)?.display === 'block';
  const cell = block ? cleanBlockCell(raw.cell) : cleanCell(raw.cell);
  return compact({
    id,
    placeId: raw.placeId,
    target: { kind: target.kind, id: target.id },
    kind: raw.kind === 'shortcut' ? 'shortcut' : 'instance',
    cell,
    mount: cell && !block ? cleanMount(raw.mount) : undefined,
    size: block ? cleanBlockSize(raw.size) : cleanSize(raw.size),
    shape: cleanShape(raw.shape),
    angle: cleanAngle(raw.angle) || undefined,
    lostName: clip(raw.lostName, MAX_TITLE) || undefined,
  } satisfies Placement);
}

function readTerms(source: unknown): Record<Id, Term> {
  const words = new Set<string>();
  /** Un mot ne désigne qu'un terme : le premier lu le garde. */
  const claim = (word: string) => !!word && !words.has(fold(word)) && !!words.add(fold(word));
  const terms = table(source, (id, raw): Term | null => {
    const label = clip(raw.label, MAX_LABEL);
    if (!claim(label)) return null;
    const note = clip(raw.note, 1000);
    const synonyms = Array.isArray(raw.synonyms) ? raw.synonyms.map((s) => clip(s, MAX_LABEL)) : [];
    return compact({
      id,
      label,
      synonyms,
      broader: ids(raw.broader),
      related: ids(raw.related),
      note: note || undefined,
    });
  });
  const list = Object.values(terms);
  // Les synonymes après tous les termes préférés, qui ont priorité sur un même mot.
  for (const term of list) term.synonyms = term.synonyms.filter(claim);
  const wanted = list.map((term) => ({ term, broader: term.broader }));
  for (const { term } of wanted) term.broader = [];
  for (const { term, broader } of wanted) {
    for (const parent of broader) {
      if (Object.hasOwn(terms, parent) && !wouldLoopTerm(terms, term.id, parent)) term.broader.push(parent);
    }
  }
  for (const term of list) {
    term.related = term.related.filter((id) => id !== term.id && Object.hasOwn(terms, id));
    for (const id of term.related) if (!terms[id].related.includes(term.id)) terms[id].related.push(term.id);
  }
  return terms;
}

/** Lève une erreur si ce n'est pas un document Seuil v1 ; répare tout le reste. */
export function sanitize(source: unknown): SeuilDocument {
  if (!isRecord(source) || source.format !== 'seuil' || source.version !== 1)
    throw new Error('unknown-format');
  if (!isId(source.homeId)) throw new Error('unknown-format');
  const terms = readTerms(source.terms);
  const items = table(source.items, (id, raw) => readItem(id, raw, terms));
  const doc: SeuilDocument = {
    format: 'seuil',
    version: 1,
    homeId: source.homeId,
    terms,
    items,
    places: table(source.places, (id, raw) => readPlace(id, raw, terms)),
    placements: table(source.placements, (id, raw) => readPlacement(id, raw, items)),
  };
  if (!Object.hasOwn(doc.places, doc.homeId)) doc.places[doc.homeId] = newPlace('Accueil', doc.homeId);
  repair(doc);
  return doc;
}

function repair(doc: SeuilDocument): void {
  const exists = ({ target }: Placement) =>
    Object.hasOwn(target.kind === 'item' ? doc.items : doc.places, target.id);
  for (const placement of Object.values(doc.placements)) {
    const stray = !Object.hasOwn(doc.places, placement.placeId);
    // Une instance sans objet ne montre rien ; un raccourci rompu garde le nom de ce qu'il visait.
    // L'Accueil n'est contenu nulle part, mais un raccourci peut y ramener.
    const homeInstance = placement.kind === 'instance' && placement.target.id === doc.homeId;
    if (stray || homeInstance || (placement.kind === 'instance' && !exists(placement)))
      delete doc.placements[placement.id];
    else if (exists(placement)) delete placement.lostName;
  }
  // placeId fait foi : chaque liste est refaite d'après lui, en gardant son ordre.
  const pending = new Map<Id, Set<Id>>(Object.keys(doc.places).map((id) => [id, new Set()]));
  for (const placement of Object.values(doc.placements)) pending.get(placement.placeId)!.add(placement.id);
  for (const place of Object.values(doc.places)) {
    const own = pending.get(place.id)!;
    const ordered = place.placementIds.filter((id) => own.delete(id));
    place.placementIds = [...ordered, ...own];
  }
  breakLoops(doc, doc.homeId);
  adoptOrphans(doc);
}

function breakLoops(doc: SeuilDocument, startId: Id) {
  for (const placement of loopingInstances(doc, startId)) placement.kind = 'shortcut';
}

/** Les lieux que plus rien ne relie à l'Accueil y reçoivent une porte ; les éléments sans présence partent. */
function adoptOrphans(doc: SeuilDocument) {
  const reachable = placesWithin(doc, doc.homeId);
  const contained = new Set(
    Object.values(doc.placements).flatMap((p) =>
      p.kind === 'instance' && p.target.kind === 'place' ? [p.target.id] : [],
    ),
  );
  const orphans = Object.keys(doc.places).filter((id) => !reachable.has(id));
  // D'abord les lieux que rien ne contient : ils ramènent leur contenu avec eux.
  orphans.sort((a, b) => Number(contained.has(a)) - Number(contained.has(b)));
  for (const id of orphans) {
    if (reachable.has(id)) continue;
    breakLoops(doc, id);
    attach(doc, doc.homeId, { target: { kind: 'place', id }, kind: 'instance' });
    for (const found of placesWithin(doc, id)) reachable.add(found);
  }
  const present = new Set(
    Object.values(doc.placements)
      .filter((p) => p.kind === 'instance')
      .map((p) => p.target.id),
  );
  for (const id of Object.keys(doc.items)) if (!present.has(id)) delete doc.items[id];
  repairRelations(doc.items);
}
