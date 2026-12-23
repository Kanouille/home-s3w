import { useMemo, useState, type FormEvent } from 'react';
import type { HistoryPage } from '../../browser/history';
import { hostOf } from '../../domain/urls';
import { t } from '../../messages/fr';
import { run } from '../../state/actions';
import { flash } from '../../state/ui';
import { closeDialog, Modal } from './Modal';

const PERIODS = ['today', '7', '30', 'last', 'all'] as const;
type Period = (typeof PERIODS)[number];

const PREFERENCES_KEY = 'seuil-history';
interface Preferences {
  period?: Period;
  /** Date du dernier import (ms). */
  importedAt?: number;
}

function readPreferences(): Preferences {
  try {
    return JSON.parse(localStorage.getItem(PREFERENCES_KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
}
function savePreferences(preferences: Preferences) {
  try {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
  } catch {
    // Seule la période proposée la prochaine fois en dépend.
  }
}

const DAY = 86_400_000;
/** Début de chaque période ; null : indisponible, faute d'import précédent. */
function periodStarts(importedAt: number | undefined): Record<Period, number | null> {
  const now = Date.now();
  return {
    today: new Date().setHours(0, 0, 0, 0),
    7: now - 7 * DAY,
    30: now - 30 * DAY,
    last: importedAt ?? null,
    all: 0,
  };
}

export function HistoryDialog({ pages, skipped }: { pages: HistoryPage[]; skipped: number[] }) {
  const [preferences] = useState(readPreferences);
  const starts = useMemo(() => periodStarts(preferences.importedAt), [preferences]);
  const [period, setPeriod] = useState<Period>(() => {
    const { period: last } = preferences;
    return last && starts[last] != null ? last : '7';
  });
  const since = (start: number | null) =>
    start === null ? [] : pages.filter((page) => page.lastVisit >= start);
  const start = starts[period] ?? 0;
  const chosen = since(start);
  const sites = new Set(chosen.map(({ url }) => hostOf(url))).size;

  function submit(e: FormEvent) {
    e.preventDefault();
    const placeName = t.dialogs.historyPlace;
    const report = run('import.history', {
      placeName,
      pages: chosen.map(({ url, title, visits }) => ({ url, title, visits })),
    });
    if (!report) return;
    savePreferences({ period, importedAt: Date.now() });
    closeDialog();
    flash(t.dialogs.historyDone(placeName, report), 7000);
  }

  return (
    <Modal>
      <form onSubmit={submit}>
        <h2>{t.dialogs.historyTitle}</h2>
        <div className="seg period" role="radiogroup" aria-label={t.dialogs.period}>
          {PERIODS.map((id) => {
            const from = starts[id];
            const title =
              from === null ? t.dialogs.noLastImport : id === 'last' ? t.dialogs.since(from) : undefined;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={period === id}
                disabled={from === null}
                className={period === id ? 'current' : undefined}
                title={title}
                onClick={() => setPeriod(id)}
              >
                {t.dialogs.periods[id]}
                <small>{from === null ? '—' : t.dialogs.pages(since(from).length)}</small>
              </button>
            );
          })}
        </div>
        <p>{t.dialogs.historySummary(chosen.length, sites, skipped.filter((at) => at >= start).length)}</p>
        <p className="hint">{t.dialogs.historyHint(t.dialogs.historyPlace)}</p>
        <menu>
          <span className="spacer" />
          <button type="button" onClick={closeDialog}>
            {t.common.cancel}
          </button>
          <button type="submit" className="primary" disabled={!chosen.length}>
            {t.common.import}
          </button>
        </menu>
      </form>
    </Modal>
  );
}
