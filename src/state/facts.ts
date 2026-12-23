// Ce qu'une fiche a à dire, prêt à être montré : dans sa fenêtre, sur son écran 3D et au clic droit.

import type { Item, SeuilDocument } from '../domain/document';
import { typeOf } from '../domain/item-types';
import { relationsOf } from '../domain/relations';
import { hostOf } from '../domain/urls';
import { fieldLabels, relationLabels, t } from '../messages/fr';

export interface Fact {
  key: string;
  label: string;
  text: string;
  /** Adresse ouverte au clic : page, courriel, appel, carte. */
  href?: string;
  /** Ce que fait ce clic, pour un menu. */
  action?: string;
}

const mapOf = (query: string) => `https://www.openstreetmap.org/${query}`;

export function factsOf({ type, fields }: Item): Fact[] {
  const facts: Fact[] = [];
  const add = (key: string, text: string, link: Pick<Fact, 'href' | 'action'> = {}) =>
    facts.push({ key, label: fieldLabels[key] ?? key, text, ...link });
  for (const { key, kind, internal } of typeOf(type)?.fields ?? []) {
    const value = fields[key];
    if (value === undefined || internal) continue;
    const text = String(value);
    if (key === 'end' || key === 'longitude')
      continue; // dits avec le début, avec la latitude
    else if (key === 'start') add(key, t.card.when(text, fields.end as string | undefined));
    else if (key === 'latitude') {
      if (fields.longitude === undefined) continue;
      const { longitude } = fields;
      const href = mapOf(`?mlat=${value}&mlon=${longitude}#map=17/${value}/${longitude}`);
      add(key, t.card.coordinates(Number(value), Number(longitude)), { href, action: t.card.seeMap });
    } else if (key === 'address')
      add(key, text, { href: mapOf(`search?query=${encodeURIComponent(text)}`), action: t.card.seeMap });
    else if (kind === 'phone')
      add(key, text, { href: 'tel:' + text.replace(/[^\d+*#]/g, ''), action: t.card.call });
    else if (kind === 'email') add(key, text, { href: 'mailto:' + text, action: t.card.write });
    else if (kind === 'url') add(key, type === 'link' ? text : hostOf(text), { href: text });
    else if (kind === 'date') add(key, t.card.day(text));
    else if (kind === 'text') add(key, text);
  }
  // Un événement qui n'a qu'une fin.
  if (fields.end && !fields.start) add('end', t.card.day(String(fields.end)));
  return facts;
}

export interface RelationGroup {
  label: string;
  items: Item[];
}

/** Éléments liés, dans les deux sens, regroupés par nature du lien. */
export function relationGroups(items: SeuilDocument['items'], item: Item): RelationGroup[] {
  const groups = new Map<string, Item[]>();
  for (const { key, inverse, itemId } of relationsOf(items, item.id)) {
    const label = relationLabels[key]?.[inverse ? 1 : 0] ?? key;
    groups.set(label, [...(groups.get(label) ?? []), items[itemId]]);
  }
  return [...groups].map(([label, linked]) => ({ label, items: linked }));
}
