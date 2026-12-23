// Listes d'actions : menus déroulants et menu du clic droit.

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { useDoc } from '../state/document';
import { useUi } from '../state/ui';
import { Icon, type IconName } from './Icon';
import { contextItems, type MenuItem } from './menu-items';

export const CONFIRM_DELAY = 4000;

/** Appelle onAway au premier appui hors de ref, tant que active. */
export function useClickAway(ref: RefObject<HTMLElement>, active: boolean, onAway: () => void) {
  const away = useRef(onAway);
  away.current = onAway;
  useEffect(() => {
    if (!active) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) away.current();
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, [ref, active]);
}

interface MenuListProps {
  items: MenuItem[];
  label: string;
  /** Après une action, ou Échap. */
  onClose: () => void;
}

export function MenuList({ items, label, onClose }: MenuListProps) {
  const ref = useRef<HTMLDivElement>(null);
  /** Entrée qui attend son second clic. */
  const [armed, setArmed] = useState<number | null>(null);

  useEffect(() => ref.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus(), []);
  useEffect(() => {
    if (armed === null) return;
    const timer = setTimeout(() => setArmed(null), CONFIRM_DELAY);
    return () => clearTimeout(timer);
  }, [armed]);

  function onKeyDown(e: KeyboardEvent) {
    const buttons = [...ref.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const focus = (index: number) => buttons[(index + buttons.length) % buttons.length]?.focus();
    if (e.key === 'ArrowDown') focus(current + 1);
    else if (e.key === 'ArrowUp') focus(current - 1);
    else if (e.key === 'Home') focus(0);
    else if (e.key === 'End') focus(buttons.length - 1);
    else if (e.key === 'Escape' || e.key === 'Tab') onClose();
    else return;
    e.preventDefault();
    e.stopPropagation(); // Échap ferme le menu, sans en plus faire quitter le lieu
  }

  return (
    <div ref={ref} className="menu-list" role="menu" aria-label={label} onKeyDown={onKeyDown}>
      {items.map((item, i) => {
        if (item === 'separator') {
          const useful = i > 0 && i < items.length - 1 && items[i - 1] !== 'separator';
          return useful && <div key={i} className="menu-sep" role="separator" />;
        }
        const isArmed = armed === i;
        const select = () => {
          if (item.confirm && !isArmed) return setArmed(i);
          onClose();
          item.onSelect();
        };
        return (
          <button
            key={i}
            type="button"
            role="menuitem"
            className={`${item.danger ? 'danger' : ''}${isArmed ? ' armed' : ''}`}
            disabled={item.disabled}
            onClick={select}
          >
            {item.icon ? <Icon name={item.icon} /> : <span className="i" />}
            <span className="menu-label">{isArmed ? item.confirm : item.label}</span>
            {item.hint && <span className="menu-hint">{item.hint}</span>}
          </button>
        );
      })}
    </div>
  );
}

interface DropdownProps {
  icon: IconName;
  label: string;
  title: string;
  /** Calculé à chaque ouverture. */
  items: () => MenuItem[];
}

export function Dropdown({ icon, label, title, items }: DropdownProps) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useClickAway(wrap, open, () => setOpen(false));
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  return (
    <div className="dropdown" ref={wrap}>
      <button
        ref={button}
        type="button"
        title={title}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Icon name={icon} />
      </button>
      {open && (
        <div className="menu-pop">
          <MenuList items={items()} label={label} onClose={close} />
        </div>
      )}
    </div>
  );
}

const closeContextMenu = () => useUi.setState({ contextMenu: null });
const MARGIN = 8;

export function ContextMenu({ label }: { label: string }) {
  const menu = useUi((s) => s.contextMenu);
  // Relu quand le document ou le panier changent : les actions proposées en dépendent.
  useDoc();
  useUi((s) => s.basket);
  const ref = useRef<HTMLDivElement>(null);
  const [corner, setCorner] = useState<{ left: number; top: number } | null>(null);
  const items = menu ? contextItems(menu.target) : [];
  const isEmpty = !items.length;
  useClickAway(ref, !!menu, closeContextMenu);

  // Près d'un bord, le menu s'ouvre vers l'intérieur de la fenêtre.
  useLayoutEffect(() => {
    if (!menu || !ref.current) return setCorner(null);
    const { width, height } = ref.current.getBoundingClientRect();
    const top = menu.y + height > innerHeight - MARGIN ? menu.y - height : menu.y;
    setCorner({
      left: Math.max(MARGIN, Math.min(menu.x, innerWidth - width - MARGIN)),
      top: Math.max(MARGIN, top),
    });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    if (isEmpty) return closeContextMenu();
    const onWheel = (e: WheelEvent) => {
      if (!ref.current?.contains(e.target as Node)) closeContextMenu();
    };
    window.addEventListener('wheel', onWheel, { capture: true, passive: true });
    window.addEventListener('resize', closeContextMenu);
    window.addEventListener('blur', closeContextMenu);
    return () => {
      window.removeEventListener('wheel', onWheel, true);
      window.removeEventListener('resize', closeContextMenu);
      window.removeEventListener('blur', closeContextMenu);
    };
  }, [menu, isEmpty]);

  if (!menu || isEmpty) return null;
  return (
    <div
      ref={ref}
      className="menu-pop ctx"
      style={corner ?? { left: menu.x, top: menu.y }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <MenuList key={`${menu.x}:${menu.y}`} items={items} label={label} onClose={closeContextMenu} />
    </div>
  );
}
