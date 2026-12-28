// Événements au format iCalendar (.ics). Home S3W enregistre des heures locales : les fuseaux sont
// convertis à la lecture, et les heures écrites en temps universel.

import { addDays, fromDate, hasTime, toDate } from '../dates';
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

/** Noms de fuseaux de Windows et d'Outlook les plus courants. */
const WINDOWS_ZONES: Record<string, string> = {
  'romance standard time': 'Europe/Paris',
  'w. europe standard time': 'Europe/Berlin',
  'central europe standard time': 'Europe/Budapest',
  'central european standard time': 'Europe/Warsaw',
  'gmt standard time': 'Europe/London',
  'greenwich standard time': 'Atlantic/Reykjavik',
  'e. europe standard time': 'Europe/Chisinau',
  'fle standard time': 'Europe/Kiev',
  'gtb standard time': 'Europe/Bucharest',
  'eastern standard time': 'America/New_York',
  'central standard time': 'America/Chicago',
  'mountain standard time': 'America/Denver',
  'pacific standard time': 'America/Los_Angeles',
  'china standard time': 'Asia/Shanghai',
  'tokyo standard time': 'Asia/Tokyo',
  'india standard time': 'Asia/Kolkata',
  utc: 'UTC',
};

const clocks = new Map<string, Intl.DateTimeFormat | null>();
/** Horloge d'un fuseau ; null s'il est inconnu. */
function clockOf(zone: string): Intl.DateTimeFormat | null {
  let clock = clocks.get(zone);
  if (clock === undefined) {
    try {
      clock = new Intl.DateTimeFormat('en-US', {
        timeZone: WINDOWS_ZONES[zone.toLowerCase()] ?? zone,
        hourCycle: 'h23',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
      });
    } catch {
      clock = null;
    }
    clocks.set(zone, clock);
  }
  return clock;
}

/** Écart entre l'heure d'un fuseau et l'heure universelle, à cet instant (ms). */
function offsetAt(clock: Intl.DateTimeFormat, time: number): number {
  const parts = Object.fromEntries(clock.formatToParts(time).map(({ type, value }) => [type, Number(value)]));
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute) - time;
}

interface Moment {
  date: string;
  /** Fuseau que Home S3W ne connaît pas : l'heure est gardée telle qu'écrite. */
  unknownZone?: string;
}

function readMoment(line: ContentLine | undefined): Moment | null {
  const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{0,2}(Z)?)?$/.exec(line?.value.trim() ?? '');
  if (!line || !match) return null;
  const [, year, month, day, hour, minute, isUtc] = match;
  if (!hour) return { date: `${year}-${month}-${day}` };
  const written = `${year}-${month}-${day}T${hour}:${minute}`;
  const wall = Date.UTC(+year, +month - 1, +day, +hour, +minute);
  if (isUtc) return { date: fromDate(new Date(wall)) };
  const zone = line.params.TZID?.[0];
  if (!zone) return { date: written };
  const clock = clockOf(zone);
  if (!clock) return { date: written, unknownZone: zone };
  // Deux passes : l'écart dépend de l'instant cherché, qui dépend de l'écart (changement d'heure).
  const near = wall - offsetAt(clock, wall);
  return { date: fromDate(new Date(wall - offsetAt(clock, near))) };
}

/** « P1DT2H30M », en minutes ; null si illisible ou négative. */
function readDuration(text: string): number | null {
  const match = /^\+?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/.exec(text.trim());
  if (!match) return null;
  const [weeks, days, hours, minutes] = match.slice(1).map((n) => Number(n ?? 0));
  return ((weeks * 7 + days) * 24 + hours) * 60 + minutes;
}

function endOf(event: Component, start: string): string | undefined {
  const end = readMoment(lineOf(event, 'DTEND'))?.date;
  const duration = readDuration(textOf(lineOf(event, 'DURATION')));
  let last = end;
  if (!end && duration) {
    const time = toDate(start).getTime() + duration * 60_000;
    last = hasTime(start) ? fromDate(new Date(time)) : addDays(start, Math.round(duration / 1440));
  }
  if (!last) return undefined;
  // Une journée entière est notée jusqu'au lendemain ; Home S3W note son dernier jour.
  if (!hasTime(last)) last = addDays(last, -1);
  return toDate(last) > toDate(start) ? last : undefined;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'" };
/** Les agendas en ligne écrivent souvent leurs descriptions en HTML. */
function plainText(text: string): string {
  if (!/<(a|b|br|div|html|li|p|span|ul)\b[^>]*>/i.test(text)) return text;
  return text
    .replace(/<a\b[^>]*\bhref="(https?:[^"]*)"[^>]*>([^<]*)<\/a>/gi, (_, url: string, label: string) =>
      label.trim() && label.trim() !== url ? `[${label.trim()}](${url})` : url,
    )
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<br\b[^>]*>|<\/(p|div|ul|ol)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_, name: string) => ENTITIES[name])
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function readEvent(event: Component, now: Date): ReadCard | null {
  const start = readMoment(lineOf(event, 'DTSTART'));
  if (!start) return null;
  const extras: Extra[] = [];
  const end = endOf(event, start.date);
  if (start.unknownZone) extras.push({ key: 'zone', value: start.unknownZone });

  const rule = Object.fromEntries(
    (lineOf(event, 'RRULE')?.value ?? '').split(';').map((part) => part.toUpperCase().split('=')),
  ) as Record<string, string | undefined>;
  const until = /^(\d{4})(\d{2})(\d{2})/.exec(rule.UNTIL ?? '');
  // « WEEKLY 2 » : toutes les deux semaines. Le détail (jours, exceptions) reste dans l'agenda d'origine.
  if (rule.FREQ) extras.push({ key: 'repeat', value: `${rule.FREQ} ${Number(rule.INTERVAL) || 1}` });
  const finish = toDate(end ?? start.date);
  if (!hasTime(end ?? start.date)) finish.setDate(finish.getDate() + 1);
  const repeats = !!rule.FREQ && (!until || toDate(until.slice(1).join('-')) >= now);

  const people = linesOf(event, 'ATTENDEE').map(({ value, params }) => {
    const email = value.replace(/^mailto:/i, '').trim();
    return { name: params.CN?.[0]?.trim() || email, email };
  });
  const where = textOf(lineOf(event, 'LOCATION')).replace(/\n+/g, ', ');
  const isAddress = /^https?:\/\/\S+$/.test(where); // réunion en ligne
  const link = lineOf(event, 'URL')?.value.trim() ?? '';
  if (isAddress && link && link !== where) extras.push({ key: 'url', value: where });
  return {
    type: 'event',
    title: textOf(lineOf(event, 'SUMMARY')).replace(/\n+/g, ' '),
    fields: {
      uid: textOf(lineOf(event, 'UID')),
      start: start.date,
      end: end ?? '',
      url: link || (isAddress ? where : ''),
    },
    notes: plainText(textOf(lineOf(event, 'DESCRIPTION'))),
    extras,
    tags: linesOf(event, 'CATEGORIES')
      .flatMap((line) => partsOf(line, ','))
      .filter(Boolean),
    where: isAddress ? undefined : where,
    attendees: people.filter(({ email }) => email.includes('@')),
    past: finish <= now && !repeats,
  };
}

/** Événements d'un fichier .ics. Écartés : annulés, sans date, et exceptions d'une série déjà lue. */
export function readEvents(text: string, now = new Date()): ReadCard[] {
  return parseComponents(text)
    .filter(({ name }) => name === 'VCALENDAR')
    .flatMap(({ children }) => children)
    .filter(
      (event) =>
        event.name === 'VEVENT' &&
        !lineOf(event, 'RECURRENCE-ID') &&
        lineOf(event, 'STATUS')?.value.trim().toUpperCase() !== 'CANCELLED',
    )
    .flatMap((event) => readEvent(event, now) ?? []);
}

export interface EventToWrite {
  item: Item;
  location?: Item;
  /** Noms des participants : ajoutés au texte, jamais comme invités, pour qu'aucun agenda ne les invite. */
  participants: string[];
  tags: string[];
}

const compact = (date: string) => date.replace(/[-:]/g, '');
const utc = (date: Date) => date.toISOString().replace(/[-:]|\.\d+/g, '');

/** Début et fin doivent être tous deux des journées, ou tous deux des heures. */
function writeDates(start: string, end: string | undefined): string[] {
  const last = end ?? start;
  if (!hasTime(start) && !hasTime(last))
    return [
      `DTSTART;VALUE=DATE:${compact(start)}`,
      `DTEND;VALUE=DATE:${compact(addDays(last, 1))}`, // le lendemain du dernier jour
    ];
  const lines = [`DTSTART:${utc(toDate(start))}`];
  if (end) lines.push(`DTEND:${utc(toDate(hasTime(end) ? end : addDays(end, 1)))}`);
  return lines;
}

export const canWriteEvent = ({ fields }: Item) => !!(fields.start ?? fields.end);

export function writeEvents(
  events: readonly EventToWrite[],
  participantsLabel: string,
  now = new Date(),
): string {
  const blocks = events
    .filter(({ item }) => canWriteEvent(item))
    .flatMap(({ item, location, participants, tags }) => {
      const { start, end, url, body } = item.fields;
      const lines = [
        'BEGIN:VEVENT',
        `UID:${escapeText(uidOf(item))}`,
        `DTSTAMP:${utc(now)}`,
        ...writeDates(String(start ?? end), start && end ? String(end) : undefined),
        `SUMMARY:${escapeText(item.title)}`,
      ];
      const where = [...new Set([location?.title, location?.fields.address].filter(Boolean))].join(', ');
      if (where) lines.push(`LOCATION:${escapeText(where)}`);
      const { latitude, longitude } = location?.fields ?? {};
      if (latitude !== undefined && longitude !== undefined)
        lines.push(`GEO:${String(latitude)};${String(longitude)}`);
      const people = participants.length ? `${participantsLabel} : ${participants.join(', ')}` : '';
      const text = [String(body ?? ''), people].filter(Boolean).join('\n\n');
      if (text) lines.push(`DESCRIPTION:${escapeText(text)}`);
      if (url) lines.push(`URL:${String(url)}`);
      if (tags.length) lines.push(`CATEGORIES:${tags.map(escapeText).join(',')}`);
      return [...lines, 'END:VEVENT'];
    });
  return writeLines([
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Home S3W//Home S3W//FR',
    'CALSCALE:GREGORIAN',
    ...blocks,
    'END:VCALENDAR',
  ]);
}
