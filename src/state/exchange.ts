// Contacts et événements échangés avec d'autres logiciels : fichiers .vcf et .ics.

import { imageSource, keepFile, STYLE_SIDE } from '../browser/images';
import { blobToJpeg } from '../browser/page-assets';
import { download, pickFile } from '../browser/platform';
import type { Id, Item } from '../domain/document';
import { toDraft, type ReadCard } from '../domain/exchange/card';
import { canWriteEvent, readEvents, writeEvents } from '../domain/exchange/icalendar';
import { readContacts, writeContacts } from '../domain/exchange/vcard';
import { linkedIds } from '../domain/relations';
import { clip, fold } from '../domain/text';
import { fieldLabels, relationLabels, t } from '../messages/fr';
import { storePlace, transact } from './actions';
import { getDoc } from './document';
import { createTags, tagFor } from './tags';
import { flash, openDialog } from './ui';

const VCARD = 'text/vcard';
const CALENDAR = 'text/calendar';

/** Texte d'un fichier : UTF-8, sinon l'ancien codage de Windows. */
async function decode(file: File): Promise<string> {
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

export async function askCards() {
  const file = await pickFile(`.vcf,.vcard,.ics,.ical,${VCARD},${CALENDAR}`);
  let cards: ReadCard[] = [];
  try {
    const text = await decode(file);
    // Le contenu fait foi, pas l'extension.
    cards = [...readContacts(text), ...readEvents(text)];
  } catch (error) {
    console.error('[Home S3W] fiches', error);
  }
  if (cards.length) openDialog({ kind: 'cards', cards, name: file.name.replace(/\.[^.]+$/, '') });
  else flash(t.exchange.nothing, 5000);
}

const labelOf = (key: string) =>
  t.exchange.extraLabels[key] ?? fieldLabels[key] ?? relationLabels[key]?.[0] ?? key;

/** Photo gardée par Home S3W ; illisible, la fiche s'en passe. */
async function keepPhoto(photo: string | undefined): Promise<string | undefined> {
  if (!photo) return undefined;
  try {
    const bytes = Uint8Array.from(atob(photo.slice(photo.indexOf(',') + 1)), (c) => c.charCodeAt(0));
    const type = photo.slice(5, photo.indexOf(';'));
    return await keepFile(new File([bytes], 'photo', { type }), STYLE_SIDE);
  } catch (error) {
    console.warn('[Home S3W] photo de contact', error);
    return undefined;
  }
}

/** Personnes invitées qui n'ont pas de fiche : leurs noms restent dans les notes. */
function withStrangers(cards: readonly ReadCard[]): ReadCard[] {
  const emails = [
    ...Object.values(getDoc().items).filter(({ type }) => type === 'contact'),
    ...cards.filter(({ type }) => type === 'contact'),
  ].map(({ fields }) => fold(String(fields.email ?? '')));
  const known = new Set(emails);
  return cards.map((card) => {
    const strangers = card.attendees.filter(({ email }) => !known.has(fold(email)));
    if (!strangers.length) return card;
    const value = strangers.map(({ name }) => name).join(', ');
    return { ...card, extras: [...card.extras, { key: 'participants', value }] };
  });
}

/** Une fiche seule va dans le lieu affiché ; plusieurs, dans un lieu au nom du fichier. */
export async function importCards(cards: readonly ReadCard[], name: string): Promise<boolean> {
  const images: (string | undefined)[] = [];
  for (const { photo } of cards) images.push(await keepPhoto(photo)); // l'une après l'autre : ménage la mémoire
  const done = transact((execute) => {
    const drafts = withStrangers(cards).map((card, i) => {
      const draft = toDraft(
        {
          ...card,
          extras: card.extras.map(({ key, value }) =>
            key === 'repeat' ? { key, value: t.exchange.repeats(value) } : { key, value },
          ),
        },
        labelOf,
      );
      const tags = createTags(
        execute,
        card.tags.map((tag) => tagFor(getDoc().terms, clip(tag, 60))),
      );
      return { ...draft, type: card.type, image: images[i], tags: [...new Set(tags)] };
    });
    const placeName = cards.length > 1 ? name || t.exchange.title : undefined;
    return execute('import.cards', { placeId: storePlace(), placeName, cards: drafts });
  });
  if (!done) return false;
  const place = getDoc().places[done.placeId].name;
  flash(t.exchange.done(done.added, done.known, place) + (done.added ? t.common.undoHint : ''), 7000);
  return true;
}

const all = (type: string) =>
  Object.values(getDoc().items)
    .filter((item) => item.type === type)
    .sort((a, b) => a.title.localeCompare(b.title, 'fr'));
const tagsOf = ({ tags }: Item) => tags.map((id) => getDoc().terms[id].label);
const linked = (item: Item, key: string): Item[] => linkedIds(item, key).map((id: Id) => getDoc().items[id]);

/** Photo d'un contact en JPEG, le seul format que tous les carnets d'adresses lisent. */
async function photoOf({ image }: Item): Promise<string | undefined> {
  const source = image && (await imageSource(image));
  // Une image restée en ligne n'est pas téléchargée pour autant.
  if (!source?.startsWith('data:')) return undefined;
  try {
    const jpeg = await blobToJpeg(await (await fetch(source)).blob(), STYLE_SIDE);
    return jpeg.slice(jpeg.indexOf(',') + 1);
  } catch (error) {
    console.warn('[Home S3W] photo de contact', error);
    return undefined;
  }
}

export async function exportContacts(items = all('contact'), name = 'contacts') {
  if (!items.length) return flash(t.exchange.noContact, 4000);
  const contacts = [];
  for (const item of items) contacts.push({ item, tags: tagsOf(item), photo: await photoOf(item) });
  download(writeContacts(contacts), `${name}.vcf`, VCARD);
  flash(t.exchange.contactsExported(items.length), 4000);
}

export function exportEvents(items = all('event'), name = 'evenements') {
  const dated = items.filter(canWriteEvent);
  if (!dated.length) return flash(t.exchange.noEvent, 4000);
  const events = dated.map((item) => ({
    item,
    location: linked(item, 'location')[0],
    participants: linked(item, 'participants').map(({ title }) => title),
    tags: tagsOf(item),
  }));
  download(writeEvents(events, relationLabels.participants[0]), `${name}.ics`, CALENDAR);
  flash(t.exchange.eventsExported(dated.length, items.length - dated.length), 5000);
}
