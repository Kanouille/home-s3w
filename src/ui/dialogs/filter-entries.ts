import { openUrl, webSearch } from '../../browser/platform';
import { fold } from '../../domain/text';
import { looksLikeUrl, normalizeUrl } from '../../domain/urls';
import { t } from '../../messages/fr';
import type { IconName } from '../Icon';

export type Section = keyof typeof t.palette.sections;
export interface Entry {
  id: string;
  section: Section;
  label: string;
  detail?: string;
  hint?: string;
  icon: IconName;
  /** Texte fouillé, sans casse ni accents. */
  text: string;
  run: (how: { newTab: boolean; reveal: boolean }) => void;
}

function webEntry(query: string): Entry {
  const url = looksLikeUrl(query) ? normalizeUrl(query) : null;
  return url
    ? {
        id: 'web',
        section: 'web',
        label: t.palette.goTo(query),
        icon: 'external',
        text: '',
        run: ({ newTab }) => openUrl(url, newTab),
      }
    : {
        id: 'web',
        section: 'web',
        label: t.palette.searchWeb(query),
        icon: 'search',
        text: '',
        run: () => webSearch(query),
      };
}

const LIMITS: Record<Section, number> = { items: 40, places: 12, tags: 8, actions: 8, web: 1 };

/** Entrées à montrer, et nombre de celles laissées de côté. Sans recherche : les actions, les premiers lieux et tags. */
export function filterEntries(all: Entry[], query: string): { shown: Entry[]; hidden: number } {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const pick = (section: Section) => all.filter((entry) => entry.section === section);
  if (!words.length)
    return {
      shown: [
        ...pick('actions'),
        ...pick('places').slice(0, LIMITS.places),
        ...pick('tags').slice(0, LIMITS.tags),
      ],
      hidden: 0,
    };
  const shown: Entry[] = [];
  let hidden = 0;
  for (const section of ['items', 'places', 'tags', 'actions'] as const) {
    const matches = pick(section).filter(({ text }) => words.every((word) => text.includes(word)));
    // Les titres qui commencent par le premier mot d'abord.
    const starts = matches.filter(({ label }) => fold(label).startsWith(words[0]));
    const others = matches.filter((entry) => !starts.includes(entry));
    shown.push(...[...starts, ...others].slice(0, LIMITS[section]));
    hidden += Math.max(0, matches.length - LIMITS[section]);
  }
  return { shown: [...shown, webEntry(query.trim())], hidden };
}
