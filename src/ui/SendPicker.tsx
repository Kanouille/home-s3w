import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import type { Id, SeuilDocument } from '../domain/document';
import { placesWithin } from '../domain/placements';
import { fold } from '../domain/text';
import { placePaths } from '../domain/trail';
import { t } from '../messages/fr';
import { useDoc } from '../state/document';
import { herePlace } from '../state/ui';
import { Icon } from './Icon';
import { useClickAway } from './Menu';

/** Lieux où envoyer ces présences : ni celui où l'on est, ni un lieu qu'on y envoie, ni celui où elles sont déjà toutes. */
function destinations(doc: SeuilDocument, ids: Id[]) {
  const placements = ids.map((id) => doc.placements[id]);
  const excluded = new Set([herePlace()]);
  for (const { target, kind } of placements) {
    if (kind === 'instance' && target.kind === 'place')
      for (const id of placesWithin(doc, target.id)) excluded.add(id);
  }
  const [first] = placements;
  if (first && placements.every((p) => p.placeId === first.placeId)) excluded.add(first.placeId);
  return placePaths(doc)
    .filter(({ id }) => !excluded.has(id))
    .map(({ id, names }) => ({
      id,
      name: doc.places[id].name,
      parents: names.slice(0, -1).join(' › '),
      text: fold([doc.places[doc.homeId].name, ...names].join(' ')),
    }));
}

interface SendPickerProps {
  title: string;
  ids: Id[];
  /** Panier ou barre de sélection : un clic hors de lui ferme la liste. */
  container: RefObject<HTMLElement>;
  onPick: (placeId: Id) => void;
  onClose: () => void;
}

/** Choix du lieu où envoyer des éléments, sans y aller. */
export function SendPicker({ title, ids, container, onPick, onClose }: SendPickerProps) {
  const doc = useDoc();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  useClickAway(container, true, onClose);

  const key = ids.join('/');
  const places = useMemo(() => destinations(doc, ids), [doc, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = places.filter(({ text }) => text.includes(fold(query)));
  const current = Math.min(active, Math.max(0, shown.length - 1));

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [current, shown.length]);

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowDown') setActive(Math.min(shown.length - 1, current + 1));
    else if (e.key === 'ArrowUp') setActive(Math.max(0, current - 1));
    else if (e.key === 'Enter' && shown[current]) onPick(shown[current].id);
    else return;
    e.preventDefault();
    e.stopPropagation(); // sinon les flèches déplacent aussi la caméra
  }

  return (
    <div className="send-picker" onKeyDown={onKeyDown}>
      <p className="send-title">{title}</p>
      <input
        autoFocus
        value={query}
        placeholder={t.basket.findPlace}
        aria-label={t.basket.findPlace}
        aria-controls="send-places"
        aria-activedescendant={shown[current] ? `send-${current}` : undefined}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
        }}
      />
      {shown.length ? (
        <ul ref={list} id="send-places" role="listbox" aria-label={t.basket.places}>
          {shown.map(({ id, name, parents }, i) => (
            <li
              key={id}
              id={`send-${i}`}
              role="option"
              aria-selected={i === current}
              onPointerEnter={() => setActive(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onPick(id)}
            >
              <Icon name={id === doc.homeId ? 'place' : 'door'} size={13} />
              <span className="send-name">{name}</span>
              {parents && <span className="send-path">{parents}</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">{t.basket.noPlace}</p>
      )}
    </div>
  );
}
