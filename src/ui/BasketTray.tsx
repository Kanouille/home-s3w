import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { Id } from '../domain/document';
import { isBroken } from '../domain/placements';
import { t } from '../messages/fr';
import { describe, nameOf, paste, placementNamed, sceneCells } from '../state/actions';
import { getView, useDoc } from '../state/document';
import { herePlace, removeFromBasket, setBasket, useHover, useUi } from '../state/ui';
import { cellAtPoint } from '../scene/Pointer';
import { movedSince } from '../scene/gestures';
import { Icon } from './Icon';
import { placementIcon } from './menu-items';
import { SendPicker } from './SendPicker';

interface Drag {
  ids: Id[];
  x: number;
  y: number;
}

const isScene = (x: number, y: number) => document.elementFromPoint(x, y)?.tagName === 'CANVAS';

/** Lieu derrière la porte que vise la souris, s'il y en a une. */
function hoveredGate(): { placeId: Id; name: string } | null {
  const target = useHover.getState().hover?.target;
  const placement = target?.kind === 'placement' ? getView().placements[target.id] : undefined;
  if (placement?.target.kind !== 'place' || isBroken(getView(), placement)) return null;
  return { placeId: placement.target.id, name: nameOf(placement) };
}

function dropAt(ids: Id[], x: number, y: number) {
  const gate = hoveredGate();
  if (gate) paste(gate.placeId, { only: ids });
  else paste(herePlace(), { only: ids, at: cellAtPoint.current(x, y) ?? sceneCells.aimed() });
}

const pasteAhead = (ids: Id[], as?: 'alias' | 'shortcut') =>
  paste(herePlace(), { only: ids, as, at: sceneCells.aimed() });

/** Hauteur du panier, pour que les messages s'affichent au-dessus. */
function useTrayHeight() {
  const tray = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = tray.current!;
    const { style } = document.documentElement;
    const observer = new ResizeObserver(() =>
      style.setProperty('--tray-h', `${element.offsetHeight + 12}px`),
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      style.removeProperty('--tray-h');
    };
  }, []);
  return tray;
}

/** Sélection de cartes : clic, ou Maj + clic pour une plage. */
function useSelection(basket: Id[]) {
  const [chosen, setChosen] = useState<Id[]>([]);
  const anchor = useRef<Id | null>(null);
  const selected = basket.filter((id) => chosen.includes(id));
  const clear = () => setChosen([]);
  function select(id: Id, range: boolean) {
    if (range && anchor.current && basket.includes(anchor.current)) {
      const [from, to] = [basket.indexOf(anchor.current), basket.indexOf(id)].sort((a, b) => a - b);
      return setChosen([...selected, ...basket.slice(from, to + 1)]);
    }
    anchor.current = id;
    setChosen(selected.includes(id) ? selected.filter((other) => other !== id) : [...selected, id]);
  }
  return { selected, select, clear };
}

/** Le panier, en bas de l'écran : les éléments coupés, à poser ici ou à envoyer ailleurs. */
export function BasketTray() {
  const doc = useDoc();
  const basket = useUi((s) => s.basket);
  const { selected, select, clear } = useSelection(basket);
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const tray = useTrayHeight();
  useHover((s) => s.hover); // la porte visée pendant un glisser

  // S'ouvre de lui-même quand un élément y entre.
  const count = useRef(basket.length);
  useEffect(() => {
    if (basket.length > count.current) setOpen(true);
    if (!basket.length) setPicking(false);
    count.current = basket.length;
  }, [basket.length]);

  /** Une action sur une carte sélectionnée porte sur toute la sélection. */
  const groupOf = (id: Id) => (selected.includes(id) ? selected : [id]);

  function startDrag(e: ReactPointerEvent, id: Id) {
    if (e.button !== 0 || (e.target as Element).closest('.tray-remove')) return;
    e.preventDefault();
    const ids = groupOf(id);
    const range = e.shiftKey;
    const from = { x: e.clientX, y: e.clientY };
    let moving = false;
    const onMove = (move: PointerEvent) => {
      moving ||= movedSince(from, move);
      if (!moving) return;
      document.body.style.cursor = 'grabbing';
      setDrag({ ids, x: move.clientX, y: move.clientY });
    };
    const onEnd = (end: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      if (moving) document.body.style.cursor = '';
      setDrag(null);
      if (end.type !== 'pointerup') return;
      if (!moving) select(id, range);
      else if (isScene(end.clientX, end.clientY)) dropAt(ids, end.clientX, end.clientY);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
  }

  function onCardKey(e: KeyboardEvent, id: Id) {
    if (e.target !== e.currentTarget) return; // la croix garde son propre clavier
    if (e.key === 'Enter') pasteAhead(groupOf(id));
    else if (e.key === ' ') select(id, e.shiftKey);
    else if (e.key === 'Delete' || e.key === 'Backspace') removeFromBasket([id]);
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  const targets = selected.length ? selected : basket;
  const dropLabel = () => {
    if (!isScene(drag!.x, drag!.y)) return t.basket.release;
    const gate = hoveredGate();
    return gate ? t.basket.dropInside(gate.name) : t.basket.dropHere;
  };

  return (
    <>
      <section ref={tray} className={'basket-tray' + (open ? ' open' : '')} aria-label={t.basket.title}>
        <button
          type="button"
          className="tray-handle"
          aria-expanded={open}
          title={open ? t.basket.fold : t.basket.unfold}
          onClick={() => setOpen(!open)}
        >
          <Icon name="scissors" size={15} />
          <span>{t.basket.title}</span>
          {basket.length > 0 && <span className="count">{basket.length}</span>}
          <span className="chev" aria-hidden="true">
            {open ? '▾' : '▴'}
          </span>
        </button>
        {open && !basket.length && (
          <div className="tray-body">
            <p className="muted">{t.basket.empty}</p>
          </div>
        )}
        {open && basket.length > 0 && (
          <div className="tray-body">
            <ul className="tray-items">
              {basket.map((id) => {
                const placement = doc.placements[id];
                if (!placement) return null;
                const name = nameOf(placement);
                const isSelected = selected.includes(id);
                return (
                  <li key={id} className={drag?.ids.includes(id) ? 'lifted' : undefined}>
                    <div
                      className={'tray-item' + (isSelected ? ' selected' : '')}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      title={t.basket.card}
                      onPointerDown={(e) => startDrag(e, id)}
                      onKeyDown={(e) => onCardKey(e, id)}
                    >
                      <Icon name={placementIcon(placement)} size={14} />
                      <span className="tray-name">{name}</span>
                      <button
                        type="button"
                        className="tray-remove"
                        aria-label={t.basket.take(name)}
                        title={t.basket.takeHint}
                        onClick={() => removeFromBasket([id])}
                      >
                        <Icon name="close" size={12} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
            {picking && (
              <SendPicker
                title={t.basket.sendTitle(describe(targets))}
                ids={targets}
                container={tray}
                onClose={() => setPicking(false)}
                onPick={(placeId) => {
                  paste(placeId, { only: targets, sending: true });
                  setPicking(false);
                  clear();
                }}
              />
            )}
            <div className="tray-actions">
              {selected.length > 0 && (
                <button type="button" className="tray-unsel" title={t.basket.unselect} onClick={clear}>
                  {t.basket.selected(selected.length)}
                  <Icon name="close" size={12} />
                </button>
              )}
              <button
                type="button"
                className="tray-send"
                aria-expanded={picking}
                title={t.basket.sendHint}
                onClick={() => setPicking(!picking)}
              >
                <Icon name="door" size={14} /> {t.basket.sendTo}
              </button>
              <button type="button" title={t.basket.pasteHint} onClick={() => pasteAhead(targets)}>
                <Icon name="paste" size={14} /> {selected.length ? t.basket.paste : t.basket.pasteAll}
              </button>
              <button type="button" title={t.basket.aliasHint} onClick={() => pasteAhead(targets, 'alias')}>
                <Icon name="alias" size={14} /> {t.basket.alias}
              </button>
              <button
                type="button"
                title={t.basket.shortcutHint}
                onClick={() => pasteAhead(targets, 'shortcut')}
              >
                <Icon name="arrow" size={14} /> {t.basket.shortcut}
              </button>
              <button
                type="button"
                title={t.basket.clearHint}
                onClick={() => (selected.length ? removeFromBasket(selected) : setBasket([]))}
              >
                {selected.length ? t.common.remove : t.basket.clear}
              </button>
            </div>
          </div>
        )}
      </section>
      {drag && (
        <div className="tray-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          <strong>{drag.ids.length === 1 ? placementNamed(drag.ids[0]) : describe(drag.ids)}</strong>
          <span>{dropLabel()}</span>
        </div>
      )}
    </>
  );
}
