import { useMemo, type FormEvent } from 'react';
import { openUrl, webSearch } from '../browser/platform';
import { looksLikeUrl, normalizeUrl } from '../domain/urls';
import { t } from '../messages/fr';
import { follow, goTo, openItem } from '../state/actions';
import { useDoc, useView } from '../state/document';
import { hitsFor } from '../state/search';
import { isFiltering, useUi } from '../state/ui';
import { Icon } from './Icon';
import { Dropdown } from './Menu';
import { dataItems, showHelp, showPalette } from './menu-items';

export const SEARCH_ID = 'q';
const setQuery = (query: string) => useUi.setState({ query });

function Breadcrumb() {
  const trail = useUi((s) => s.trail);
  const { places } = useView();
  const last = trail.length - 1;
  return (
    <nav className="crumbs-nav" aria-label={t.bar.location}>
      <ol className="crumbs">
        {trail.map((id, i) => (
          <li key={id}>
            {i < last ? (
              <button type="button" onClick={() => follow(trail.slice(0, i + 1))}>
                {places[id]?.name}
              </button>
            ) : (
              <span aria-current="location">{places[id]?.name}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

function SearchField() {
  const query = useUi((s) => s.query);
  const doc = useDoc();
  const found = useMemo(() => (isFiltering(query) ? [...hitsFor(doc, query).found] : []), [doc, query]);
  const text = query.trim();
  const only = found.length === 1 ? found[0] : null;
  const onlyName = only && (doc.items[only]?.title ?? doc.places[only]?.name);
  const hint = !text
    ? ''
    : onlyName
      ? t.bar.enterOpens(onlyName)
      : looksLikeUrl(text)
        ? t.bar.enterGoes(text)
        : t.bar.enterSearches(found.length);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text) return;
    const url = looksLikeUrl(text) ? normalizeUrl(text) : null;
    if (only && doc.items[only]) openItem(doc.items[only]);
    else if (only) {
      setQuery('');
      goTo(only);
    } else if (url) openUrl(url);
    else webSearch(text);
  }

  return (
    <form className="search" role="search" onSubmit={submit}>
      <Icon name="search" />
      <input
        id={SEARCH_ID}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Escape' || !query) return;
          e.preventDefault();
          setQuery('');
        }}
        placeholder={t.bar.placeholder}
        aria-label={t.bar.search}
        aria-describedby="q-hint"
        autoComplete="off"
        autoFocus
      />
      <kbd className="search-key" aria-hidden="true">
        /
      </kbd>
      <p id="q-hint" className="hint">
        {hint}
      </p>
    </form>
  );
}

/** Barre du haut : où l'on est, recherche rapide, données et aide. */
export function TopBar() {
  return (
    <header className="bar">
      <Breadcrumb />
      <SearchField />
      <div className="actions">
        <button type="button" className="palette-btn" title={t.bar.searchAllHint} onClick={showPalette}>
          <Icon name="search" />
          <span>{t.bar.searchAll}</span>
          <kbd>Ctrl K</kbd>
        </button>
        <Dropdown icon="more" label={t.bar.data} title={t.bar.dataHint} items={dataItems} />
        <button type="button" aria-label={t.bar.help} title={t.bar.helpHint} onClick={showHelp}>
          <Icon name="help" />
        </button>
      </div>
    </header>
  );
}
