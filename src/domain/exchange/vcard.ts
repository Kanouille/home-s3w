// Contacts au format vCard : versions 2.1, 3.0 et 4.0 en lecture, 3.0 en écriture (la mieux acceptée).

import { isDataImage } from '../assets';
import { cleanDate } from '../dates';
import type { Item } from '../document';
import { uidOf, type Extra, type ReadCard } from './card';
import {
  escapeText,
  lineOf,
  linesOf,
  parseComponents,
  partsOf,
  textOf,
  writeLines,
  type Component,
  type ContentLine,
} from './content-lines';

/** Groupes que Google ajoute à tous les contacts. */
const SYSTEM_GROUP = /^(\* )?my ?contacts$/i;

/** L'adresse en une ligne : « 12 rue des Lilas, 69003 Lyon, France ». */
function addressOf(line: ContentLine): string {
  const [box, extra, street, city, region, code, country] = partsOf(line, ';');
  return [box, extra, street, [code, city].filter(Boolean).join(' '), region, country]
    .filter(Boolean)
    .join(', ')
    .replace(/\n+/g, ', ');
}

function nameOf(card: Component): string {
  const full = textOf(lineOf(card, 'FN'));
  const structured = lineOf(card, 'N');
  if (full || !structured) return full;
  const [family, given, middle, prefix] = partsOf(structured, ';');
  return [prefix, given, middle, family].filter(Boolean).join(' ');
}

/** « 1980-04-02 », « 19800402 », avec ou sans heure. Sans année (« --0402 »), ce n'est pas une date. */
function readBirthday(text: string): { date?: string; other?: string } {
  if (!text) return {};
  const match = /^(\d{4}|--)-?(\d{2})-?(\d{2})/.exec(text);
  if (!match) return { other: text };
  const [, year, month, day] = match;
  // 1604 : l'année qu'écrivent les appareils Apple quand elle est inconnue.
  if (year === '--' || year === '1604') return { other: `${day}/${month}` };
  const date = cleanDate(`${year}-${month}-${day}`);
  return date ? { date } : { other: text };
}

/** Seulement une photo contenue dans le fichier : une adresse serait appelée à chaque affichage. */
function photoOf(line: ContentLine | undefined): string | undefined {
  if (!line) return undefined;
  const value = line.value.replace(/\s/g, '');
  if (isDataImage(value)) return value;
  const type = [...(line.params.TYPE ?? []), ...(line.params.MEDIATYPE ?? [])]
    .map((t) => t.toLowerCase().replace('image/', '').replace('jpg', 'jpeg'))
    .find((t) => /^(jpeg|png|gif|webp)$/.test(t));
  const image = `data:image/${type ?? 'jpeg'};base64,${value}`;
  return !/^https?:/i.test(value) && isDataImage(image) ? image : undefined;
}

function readCard(card: Component): ReadCard {
  const extras: Extra[] = [];
  /** La première valeur va dans le champ, la préférée d'abord ; les autres sont gardées à part. */
  const first = (name: string, key: string, read: (line: ContentLine) => string = textOf) => {
    const isPreferred = ({ params }: ContentLine) =>
      params.PREF || params.TYPE?.some((type) => type.toLowerCase() === 'pref') ? 0 : 1;
    const lines = linesOf(card, name).sort((a, b) => isPreferred(a) - isPreferred(b));
    const [value = '', ...others] = [...new Set(lines.map(read).filter(Boolean))];
    extras.push(...others.map((other) => ({ key, value: other })));
    return value;
  };
  const birthday = readBirthday(textOf(lineOf(card, 'BDAY')));
  if (birthday.other) extras.push({ key: 'birthday', value: birthday.other });
  const fields = {
    uid: textOf(lineOf(card, 'UID')),
    phone: first('TEL', 'phone', (line) => textOf(line).replace(/^tel:/i, '')),
    email: first('EMAIL', 'email'),
    organization: first('ORG', 'organization', (line) => partsOf(line, ';').filter(Boolean).join(', ')),
    address: first('ADR', 'address', addressOf),
    birthday: birthday.date ?? '',
    url: first('URL', 'url'),
  };
  const role = first('TITLE', 'role');
  if (role) extras.push({ key: 'role', value: role });
  return {
    type: 'contact',
    title: nameOf(card) || fields.organization || fields.email || fields.phone,
    fields,
    notes: linesOf(card, 'NOTE').map(textOf).filter(Boolean).join('\n\n'),
    extras,
    tags: linesOf(card, 'CATEGORIES')
      .flatMap((line) => partsOf(line, ','))
      .filter((tag) => tag && !SYSTEM_GROUP.test(tag)),
    photo: photoOf(lineOf(card, 'PHOTO')),
    attendees: [],
  };
}

/** Contacts d'un fichier .vcf. Une carte sans rien qui la nomme est ignorée. */
export const readContacts = (text: string): ReadCard[] =>
  parseComponents(text)
    .filter(({ name }) => name === 'VCARD')
    .map(readCard)
    .filter(({ title }) => title);

export interface ContactToWrite {
  item: Item;
  tags: string[];
  /** Photo JPEG en base64, sans en-tête. */
  photo?: string;
}

export function writeContacts(contacts: readonly ContactToWrite[]): string {
  return contacts
    .map(({ item, tags, photo }) => {
      const { fields } = item;
      const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${escapeText(item.title)}`];
      // Home S3W ne sépare pas nom et prénom : deviner donnerait des noms faux.
      lines.push(`N:;${escapeText(item.title)};;;`, `UID:${escapeText(uidOf(item))}`);
      const add = (name: string, value: unknown) =>
        value && lines.push(`${name}:${escapeText(String(value))}`);
      add('TEL', fields.phone);
      add('EMAIL', fields.email);
      add('ORG', fields.organization);
      if (fields.address) lines.push(`ADR:;;${escapeText(String(fields.address))};;;;`);
      add('BDAY', fields.birthday);
      if (fields.url) lines.push(`URL:${String(fields.url)}`);
      add('NOTE', fields.body);
      if (tags.length) lines.push(`CATEGORIES:${tags.map(escapeText).join(',')}`);
      if (photo) lines.push(`PHOTO;ENCODING=b;TYPE=JPEG:${photo}`);
      return writeLines([...lines, 'END:VCARD']);
    })
    .join('');
}
