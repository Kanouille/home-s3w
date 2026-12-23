// Dates telles qu'elles sont enregistrées : heure locale, sans fuseau. « 2026-12-23 » est une journée,
// « 2026-12-23T14:30 » un moment.

const DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/;

export const hasTime = (date: string) => date.includes('T');
/** Moment local d'une date JavaScript. */
export function fromDate(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  const day = [String(date.getFullYear()).padStart(4, '0'), two(date.getMonth() + 1), two(date.getDate())];
  return `${day.join('-')}T${two(date.getHours())}:${two(date.getMinutes())}`;
}
/** La journée qui suit (ou précède) de n jours. */
export function addDays(date: string, n: number): string {
  const day = toDate(date.slice(0, 10));
  day.setDate(day.getDate() + n);
  return fromDate(day).slice(0, 10);
}
export const toDate = (date: string) => new Date(hasTime(date) ? date : `${date}T00:00`);

/** Date valide, sans son heure si elle n'est pas permise ; le 31 février est refusé. */
export function cleanDate(value: unknown, time = false): string | undefined {
  if (typeof value !== 'string' || !DATE.test(value)) return undefined;
  const parsed = toDate(value);
  if (Number.isNaN(parsed.getTime()) || parsed.getDate() !== Number(value.slice(8, 10))) return undefined;
  return time ? value : value.slice(0, 10);
}
