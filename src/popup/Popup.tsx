// Fenêtre du bouton du navigateur : range la page en cours dans un lieu. Elle écrit directement dans
// le stockage ; les pages d'accueil ouvertes se mettent à jour d'elles-mêmes.

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Session } from '../commands/session';
import type { Id, SeuilDocument } from '../domain/document';
import { MAX_TITLE } from '../domain/item-types';
import { fold } from '../domain/text';
import { placePaths } from '../domain/trail';
import { hostOf } from '../domain/urls';
import { t } from '../messages/fr';
import { loadDocument, saveDocument } from '../storage/document-storage';
import { currentPage, linkFields, type CurrentPage } from './page';

const PREFERENCES_KEY = 'seuil-popup';
interface Preferences {
  placeId?: Id;
  capture?: boolean;
}
function readPreferences(): Preferences {
  try {
    return JSON.parse(localStorage.getItem(PREFERENCES_KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

const CLOSE_DELAY = 1100;

interface PlaceEntry {
  id: Id;
  name: string;
  parents: string;
  path: string;
  depth: number;
}

function listPlaces(doc: SeuilDocument): PlaceEntry[] {
  return placePaths(doc).map(({ id, names }) => ({
    id,
    name: doc.places[id].name,
    parents: names.slice(0, -1).join(' › '),
    path: names.join(' › ') || doc.places[id].name,
    depth: names.length,
  }));
}

/** Lieux qui contiennent déjà cette adresse. */
function placesWith(doc: SeuilDocument, url: string): string[] {
  const items = new Set(
    Object.values(doc.items).flatMap((item) => (item.fields.url === url ? [item.id] : [])),
  );
  const found = Object.values(doc.placements).filter(({ target }) => items.has(target.id));
  return [...new Set(found.map(({ placeId }) => doc.places[placeId].name))];
}

export function Popup() {
  const [loaded, setLoaded] = useState<{ doc: SeuilDocument; page: CurrentPage | null } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    Promise.all([loadDocument(), currentPage()]).then(
      ([doc, page]) => setLoaded({ doc, page }),
      () => setFailed(true),
    );
  }, []);
  const message = failed ? t.start.failed : !loaded ? t.popup.loading : t.popup.notAPage;
  if (loaded?.page) return <AddPage doc={loaded.doc} page={loaded.page} />;
  return (
    <div className="pp">
      <h1>{t.popup.title}</h1>
      <p className="muted">{message}</p>
    </div>
  );
}

function AddPage({ doc, page }: { doc: SeuilDocument; page: CurrentPage }) {
  const [preferences] = useState(readPreferences);
  const places = useMemo(() => listPlaces(doc), [doc]);
  const already = useMemo(() => placesWith(doc, page.url), [doc, page]);
  const [title, setTitle] = useState(page.title.slice(0, MAX_TITLE));
  const [capture, setCapture] = useState(preferences.capture ?? true);
  const [query, setQuery] = useState('');
  const [placeId, setPlaceId] = useState(
    places.some(({ id }) => id === preferences.placeId) ? preferences.placeId! : doc.homeId,
  );
  /** Nom du lieu à créer dans le lieu choisi ; null : pas de création. */
  const [newName, setNewName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);

  const matching = (text: string) => places.filter(({ path }) => fold(path).includes(fold(text)));
  const shown = matching(query);
  const selected = places.find(({ id }) => id === placeId)!;
  const creates = !!newName?.trim();

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [placeId, query]);

  async function add() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const fields = await linkFields(page, capture);
      // Relu juste avant d'écrire : une page d'accueil ouverte a pu le modifier entre-temps.
      const session = new Session(await loadDocument());
      const result = session.transact((run) => {
        const target = creates ? run('place.create', { parentId: placeId, name: newName! }).placeId : placeId;
        run('item.create', { placeId: target, items: [{ type: 'link', title, fields }] });
        return target;
      });
      if (!result.ok) {
        setError(t.popup.changed);
        return setBusy(false);
      }
      await saveDocument(session.document);
      localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ placeId: result.value, capture }));
      setDone(session.document.places[result.value].name);
      setTimeout(() => window.close(), CLOSE_DELAY);
    } catch (reason) {
      console.error('[Seuil] ajout de la page', reason);
      setError(t.popup.failed);
      setBusy(false);
    }
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      return void add();
    }
    // ↑ ↓ parcourent les lieux depuis n'importe quel champ.
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step || !shown.length) return;
    e.preventDefault();
    const next = shown.findIndex(({ id }) => id === placeId) + step;
    setPlaceId(shown[Math.max(0, Math.min(shown.length - 1, next))].id);
  }

  function filter(text: string) {
    setQuery(text);
    const matches = matching(text);
    if (matches.length && !matches.some(({ id }) => id === placeId)) setPlaceId(matches[0].id);
  }

  if (done)
    return (
      <div className="pp">
        <p className="ok">
          ✓ {t.popup.done} <b>{done}</b>
        </p>
      </div>
    );
  return (
    <div className="pp" onKeyDown={onKeyDown}>
      <h1>{t.popup.title}</h1>
      <label className="pp-field">
        <span>{t.editor.title}</span>
        <input
          value={title}
          maxLength={MAX_TITLE}
          placeholder={hostOf(page.url)}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <p className="pp-url" title={page.url}>
        {page.url}
      </p>
      <label className="pp-check">
        <input type="checkbox" checked={capture} onChange={(e) => setCapture(e.target.checked)} />
        {t.popup.capture}
      </label>
      {already.length > 0 && <p className="pp-warn">{t.popup.already(already.join(' · '))}</p>}

      <div className="pp-head">
        <span>{t.popup.place}</span>
        <input
          type="search"
          value={query}
          autoFocus
          placeholder={t.popup.filter}
          onChange={(e) => filter(e.target.value)}
        />
      </div>
      <ul className="pp-list" role="listbox" ref={list} aria-label={t.basket.places}>
        {shown.map(({ id, name, parents, depth }) => (
          <li
            key={id}
            role="option"
            aria-selected={id === placeId}
            className={id === placeId ? 'on' : undefined}
            style={{ paddingLeft: 8 + depth * 14 }}
            onClick={() => setPlaceId(id)}
            onDoubleClick={() => void add()}
          >
            <span className="pp-name">{name}</span>
            {parents && <span className="pp-path">{parents}</span>}
          </li>
        ))}
        {!shown.length && <li className="muted">{t.basket.noPlace}</li>}
      </ul>

      {newName === null ? (
        <button type="button" className="pp-link" onClick={() => setNewName('')}>
          {t.popup.newPlace}
        </button>
      ) : (
        <div className="pp-new">
          <input
            value={newName}
            maxLength={MAX_TITLE}
            autoFocus
            placeholder={t.popup.newPlaceName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <p className="muted">{t.popup.inside(selected.name)}</p>
          <button type="button" className="pp-link" onClick={() => setNewName(null)}>
            {t.common.cancel}
          </button>
        </div>
      )}

      {error && <p className="pp-warn">{error}</p>}
      <div className="pp-actions">
        <button type="button" className="primary" disabled={busy} onClick={() => void add()}>
          {creates ? t.popup.createAndAdd : t.common.add}
        </button>
      </div>
    </div>
  );
}
