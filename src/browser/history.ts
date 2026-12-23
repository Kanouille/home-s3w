import { normalizeUrl } from '../domain/urls';
import { extension } from './platform';

export interface HistoryPage {
  url: string;
  title: string;
  /** Visites depuis toujours : le navigateur ne donne pas le détail par période. */
  visits: number;
  lastVisit: number;
}

/** Pages de l'historique, de la plus à la moins visitée. skipped : dernière visite de celles qui ne sont pas du web. */
export async function readHistory(): Promise<{ pages: HistoryPage[]; skipped: number[] }> {
  const entries = await extension!.history.search({ text: '', startTime: 0, maxResults: 1_000_000 });
  // Deux entrées peuvent aboutir à la même adresse une fois normalisée : leurs visites s'additionnent.
  const byUrl = new Map<string, HistoryPage>();
  const skipped: number[] = [];
  for (const entry of entries) {
    const lastVisit = entry.lastVisitTime ?? 0;
    const visits = entry.visitCount || 1;
    const url = /^(https?|file):/i.test(entry.url ?? '') ? normalizeUrl(entry.url) : null;
    if (!url) {
      skipped.push(lastVisit);
      continue;
    }
    const known = byUrl.get(url);
    if (known) {
      known.visits += visits;
      known.lastVisit = Math.max(known.lastVisit, lastVisit);
    } else byUrl.set(url, { url, title: entry.title ?? '', visits, lastVisit });
  }
  return { pages: [...byUrl.values()].sort((a, b) => b.visits - a.visits), skipped };
}
