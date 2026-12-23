// Entrées en nombre : favoris et historique du navigateur, contacts et événements d'un fichier.

import { identityOf } from '../domain/exchange/card';
import { newId, newPlace, type Id, type Item, type SeuilDocument } from '../domain/document';
import { cleanFields, MAX_TITLE, titleFor, typeOf } from '../domain/item-types';
import { attach, placementsIn, placesWithin } from '../domain/placements';
import { clip, fold } from '../domain/text';
import { hostOf } from '../domain/urls';
import { cleanImage } from '../domain/assets';
import { command, refuse } from './command';
import { getPlace, getTerm } from './lookup';
import { s, type Schema } from './schema';

interface Page {
  url: string;
  title?: string;
  visits?: number;
}
export interface Folder {
  name: string;
  pages: Page[];
  folders: Folder[];
}

const page: Schema<Page> = s.object({
  url: s.string(),
  title: s.optional(s.string()),
  visits: s.optional(s.number()),
});
const folder: Schema<Folder> = {
  json: { type: 'object', description: 'dossier : name, pages [{url, title}], folders [dossier]' },
  parse: (value, path) =>
    s.object({ name: s.string(), pages: s.list(page, 0), folders: s.list(folder, 0) }).parse(value, path),
};

const card = s.object({
  type: s.oneOf('contact', 'event'),
  title: s.string(),
  fields: s.record('champs du type'),
  image: s.optional(s.string('adresse http(s) ou référence asset:…')),
  tags: s.optional(s.list(s.id('terme du thésaurus'), 0)),
  where: s.optional(s.string('lieu d’un événement, en toutes lettres')),
  attendees: s.optional(s.list(s.string('courriel d’un participant'), 0)),
});

const itemsIn = (doc: SeuilDocument, placeId: Id): Item[] =>
  placementsIn(doc, placeId).flatMap(({ target }) =>
    target.kind === 'item' && doc.items[target.id] ? [doc.items[target.id]] : [],
  );
const linksByUrl = (items: Item[]) =>
  new Map(items.filter((i) => i.type === 'link').map((item) => [String(item.fields.url), item]));

/** Lieux directement derrière les portes d'un lieu, par nom (raccourcis exclus). */
function placesByName(doc: SeuilDocument, parentId: Id): Map<string, Id> {
  const found = new Map<string, Id>();
  for (const { target, kind } of placementsIn(doc, parentId)) {
    if (kind !== 'instance' || target.kind !== 'place') continue;
    const { name } = doc.places[target.id];
    if (!found.has(name)) found.set(name, target.id);
  }
  return found;
}

function openPlace(
  doc: SeuilDocument,
  known: Map<string, Id>,
  parentId: Id,
  rawName: string,
): { id: Id; isNew: boolean } {
  const name = clip(rawName, MAX_TITLE) || 'Sans nom';
  const existing = known.get(name);
  if (existing) return { id: existing, isNew: false };
  const place = newPlace(name);
  doc.places[place.id] = place;
  attach(doc, parentId, { target: { kind: 'place', id: place.id }, kind: 'instance' });
  known.set(name, place.id);
  return { id: place.id, isNew: true };
}

function readLink({ url, title, visits }: Page): Item | null {
  const type = typeOf('link')!;
  const result = cleanFields(type, { url, visits }, false);
  return result.ok
    ? {
        id: newId(),
        type: 'link',
        title: titleFor(type, title, result.fields),
        fields: result.fields,
        tags: [],
      }
    : null;
}

function addItem(doc: SeuilDocument, placeId: Id, item: Item) {
  doc.items[item.id] = item;
  attach(doc, placeId, { target: { kind: 'item', id: item.id }, kind: 'instance' });
}

export const importCommands = {
  'import.folders': command({
    summary:
      'Importe des dossiers de favoris comme lieux. Un lieu de même nom est complété, sans doublon d’adresse.',
    params: s.object({ parentId: s.id(), folders: s.list(folder) }),
    run(doc, { parentId, folders }) {
      getPlace(doc, parentId);
      let added = 0;
      const importInto = (placeId: Id, list: Folder[]) => {
        const known = placesByName(doc, placeId);
        for (const source of list) {
          const { id } = openPlace(doc, known, placeId, source.name);
          const links = linksByUrl(itemsIn(doc, id));
          for (const entry of source.pages) {
            const item = readLink(entry);
            if (!item || links.has(String(item.fields.url))) continue;
            links.set(String(item.fields.url), item);
            addItem(doc, id, item);
            added++;
          }
          importInto(id, source.folders);
        }
      };
      importInto(parentId, folders);
      return { added };
    },
  }),

  'import.history': command({
    summary:
      'Range des pages visitées dans un lieu, une porte par site. Une page déjà là voit sa fréquence mise à jour.',
    params: s.object({ placeName: s.string(), pages: s.list(page) }),
    run(doc, { placeName, pages }) {
      const { id: rootId } = openPlace(doc, placesByName(doc, doc.homeId), doc.homeId, placeName);
      const known = linksByUrl([...placesWithin(doc, rootId)].flatMap((id) => itemsIn(doc, id)));
      const sites = placesByName(doc, rootId);
      const touched = new Set<Id>();
      const report = { added: 0, updated: 0, sites: 0 };
      for (const entry of pages) {
        const item = readLink(entry);
        if (!item) continue;
        const url = String(item.fields.url);
        const existing = known.get(url);
        if (existing) {
          if (item.fields.visits && existing.fields.visits !== item.fields.visits) {
            existing.fields.visits = item.fields.visits;
            report.updated++;
          }
          continue;
        }
        const site = openPlace(doc, sites, rootId, hostOf(url));
        if (site.isNew) report.sites++;
        addItem(doc, site.id, item);
        known.set(url, item);
        touched.add(site.id);
        report.added++;
      }
      // Les pages les plus visitées d'abord : ce sont elles qui prennent les cases près de l'entrée.
      const visits = (id: Id) => Number(doc.items[doc.placements[id].target.id]?.fields.visits ?? 0);
      for (const id of touched) {
        const place = doc.places[id];
        const order = new Map(place.placementIds.map((p) => [p, visits(p)]));
        place.placementIds = [...order.keys()].sort((a, b) => order.get(b)! - order.get(a)!);
      }
      return report;
    },
  }),

  'import.cards': command({
    summary:
      'Ajoute des contacts et des événements dans un lieu, ou dans un nouveau lieu si placeName est donné. Une fiche déjà présente n’est ni doublée ni modifiée. Le lieu d’un événement est retrouvé ou créé ; ses participants sont reliés aux contacts de même courriel.',
    params: s.object({ placeId: s.id(), placeName: s.optional(s.string()), cards: s.list(card) }),
    run(doc, { placeId, placeName, cards }) {
      getPlace(doc, placeId);
      const known = new Set(Object.values(doc.items).flatMap(identityOf));
      const locations = new Map<string, Id>();
      const contacts = new Map<string, Id>();
      const remember = (item: Item) => {
        if (item.type === 'location')
          // Par nom, par adresse, ou « nom, adresse » : tel que Seuil l'écrit dans un agenda.
          for (const name of [
            item.title,
            item.fields.address,
            `${item.title}, ${String(item.fields.address)}`,
          ])
            if (name) locations.set(fold(String(name)), item.id);
        if (item.type === 'contact' && item.fields.email)
          contacts.set(fold(String(item.fields.email)), item.id);
      };
      Object.values(doc.items).forEach(remember);

      let into = placeName ? '' : placeId;
      const add = (item: Item) => {
        // Le nouveau lieu ne naît que s'il a quelque chose à contenir.
        into ||= openPlace(doc, placesByName(doc, placeId), placeId, placeName!).id;
        addItem(doc, into, item);
        remember(item);
        return item.id;
      };
      const locationNamed = (text: string) => {
        const address = text.slice(0, 500);
        return (
          locations.get(fold(address)) ??
          add({ id: newId(), type: 'location', title: clip(text, MAX_TITLE), fields: { address }, tags: [] })
        );
      };

      const report = { added: 0, known: 0, placeId };
      for (const { type, title, fields, image, tags = [], where, attendees = [] } of cards) {
        const definition = typeOf(type)!;
        const result = cleanFields(definition, fields, false);
        if (!result.ok) refuse('field-invalid', result.field);
        const item: Item = {
          id: newId(),
          type,
          title: titleFor(definition, title, result.fields),
          fields: result.fields,
          tags: tags.map((id) => getTerm(doc, id).id),
        };
        const keys = identityOf({ type, title: item.title, fields: item.fields });
        if (keys.some((key) => known.has(key))) {
          report.known++;
          continue;
        }
        keys.forEach((key) => known.add(key));
        if (image) item.image = cleanImage(image) ?? refuse('invalid-params', 'image');
        if (type === 'event') {
          if (where?.trim()) item.fields.location = [locationNamed(where.trim())];
          const people = attendees.flatMap((email) => contacts.get(fold(email)) ?? []);
          if (people.length) item.fields.participants = [...new Set(people)];
        }
        add(item);
        report.added++;
      }
      return { ...report, placeId: into || placeId };
    },
  }),
};
