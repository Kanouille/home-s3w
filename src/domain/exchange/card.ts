// Fiche lue dans un fichier vCard ou iCalendar, et ce qu'elle devient dans Home S3W. Rien n'est perdu en
// silence : ce que les champs d'une fiche ne peuvent pas recevoir est gardé dans ses notes.

import { cleanFields, MAX_TITLE, typeOf } from '../item-types';
import type { Item } from '../document';
import { fold } from '../text';

/** Une information sans champ à elle : second numéro, fonction, répétition… */
export interface Extra {
  key: string;
  value: string;
}

export interface ReadCard {
  type: 'contact' | 'event';
  title: string;
  fields: Record<string, string>;
  notes: string;
  extras: Extra[];
  tags: string[];
  /** Image contenue dans le fichier (data:…). */
  photo?: string;
  /** Lieu d'un événement, en toutes lettres. */
  where?: string;
  attendees: { name: string; email: string }[];
  /** Événement terminé, et qui ne se répète plus. */
  past?: boolean;
}

export interface CardDraft {
  type: string;
  title: string;
  fields: Record<string, string>;
  where?: string;
  attendees?: string[];
}

/** Sépare ce que les champs acceptent du reste, qui rejoint les notes sous le libellé donné. */
export function toDraft(card: ReadCard, labelOf: (key: string) => string): CardDraft {
  const type = typeOf(card.type)!;
  const fields: Record<string, string> = {};
  const extras = [...card.extras];
  for (const [key, value] of Object.entries(card.fields)) {
    if (!value) continue;
    const checked = cleanFields(type, { [key]: value }, false);
    if (checked.ok && checked.fields[key] !== undefined) fields[key] = String(checked.fields[key]);
    else extras.push({ key, value });
  }
  const body = [
    card.title.length > MAX_TITLE ? card.title : '',
    card.notes,
    extras.map(({ key, value }) => `- ${labelOf(key)} : ${value.replace(/\n+/g, ', ')}`).join('\n'),
  ]
    .filter(Boolean)
    .join('\n\n');
  return {
    type: card.type,
    title: card.title,
    fields: { ...fields, ...(body && { body }) },
    ...(card.where && { where: card.where }),
    ...(card.attendees.length && { attendees: card.attendees.map(({ email }) => email) }),
  };
}

/** Identifiant d'une fiche dans les fichiers échangés : le sien si elle en vient, sinon celui de Home S3W. */
export const uidOf = ({ id, fields }: Pick<Item, 'id' | 'fields'>) => String(fields.uid ?? `${id}@seuil`);

const digits = (phone: unknown) => String(phone ?? '').replace(/\D/g, '');

/** Clés d'une fiche : deux fiches qui en partagent une sont la même. */
export function identityOf(item: Pick<Item, 'type' | 'title' | 'fields'> & { id?: string }): string[] {
  const { id, type, title, fields } = item;
  const name = `${type}|${fold(title)}`;
  const keys = id || fields.uid ? [`uid|${uidOf({ id: id ?? '', fields })}`] : [];
  if (type === 'event') return fields.start ? [...keys, `${name}|${String(fields.start)}`] : keys;
  if (fields.email) keys.push(`${name}|${fold(String(fields.email))}`);
  if (digits(fields.phone)) keys.push(`${name}|${digits(fields.phone)}`);
  if (!fields.email && !fields.phone) keys.push(name);
  return keys;
}
