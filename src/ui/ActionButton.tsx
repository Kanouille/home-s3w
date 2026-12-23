import { useRef, useState } from 'react';
import { t } from '../messages/fr';
import { editHere, redo, undo } from '../state/actions';
import { session, useDoc } from '../state/document';
import { setMode, setTool, useUi, type Tool } from '../state/ui';
import { Icon, type IconName } from './Icon';
import { MenuList, useClickAway } from './Menu';
import { addItems } from './menu-items';

const TOOLS: [Tool, IconName][] = [
  ['edit', 'pencil'],
  ['cut', 'scissors'],
  ['resize', 'resize'],
  ['paste', 'paste'],
  ['zone', 'zone'],
  ['delete', 'trash'],
];

function ToolRow() {
  const tool = useUi((s) => s.tool);
  const hasBasket = useUi((s) => s.basket.length > 0);
  return (
    <div className="tool-row" role="toolbar" aria-label={t.tools.toolbar}>
      {TOOLS.map(([id, icon]) => (
        <button
          key={id}
          type="button"
          title={t.tools[id].hint}
          className={`${tool === id ? 'current' : ''}${id === 'delete' ? ' danger' : ''}`}
          aria-pressed={tool === id}
          disabled={id === 'paste' && !hasBasket}
          onClick={() => setTool(id)}
        >
          <Icon name={icon} />
          <span>{t.tools[id].label}</span>
        </button>
      ))}
    </div>
  );
}

function Dial({ editing, onClose }: { editing: boolean; onClose: () => void }) {
  const [adding, setAdding] = useState(false);
  useDoc(); // l'historique change avec le document
  const pick = (action: () => void) => () => {
    onClose();
    action();
  };
  if (adding)
    return (
      <div className="fab-dial">
        <button type="button" className="fab-back" onClick={() => setAdding(false)}>
          <Icon name="back" />
          <span>{t.common.add}</span>
        </button>
        <MenuList label={t.common.add} items={addItems()} onClose={onClose} />
      </div>
    );
  const modes = [
    { mode: 'browse', icon: 'cursor', label: t.dial.browse, hint: t.dial.browseHint, current: !editing },
    { mode: 'edit', icon: 'pencil', label: t.dial.edit, hint: t.dial.editHint, current: editing },
  ] as const;
  return (
    <div className="fab-dial" role="menu" aria-label={t.dial.actions}>
      {modes.map(({ mode, icon, label, hint, current }) => (
        <button
          key={mode}
          type="button"
          role="menuitemradio"
          aria-checked={current}
          className={current ? 'current' : undefined}
          title={hint}
          onClick={pick(() => setMode(mode))}
        >
          <Icon name={icon} />
          <span>{label}</span>
        </button>
      ))}
      <button type="button" role="menuitem" title={t.dial.placeHint} onClick={pick(editHere)}>
        <Icon name="place" />
        <span>{t.dial.place}</span>
      </button>
      <div className="menu-sep" role="separator" />
      <button
        type="button"
        role="menuitem"
        className="add"
        aria-haspopup="menu"
        onClick={() => setAdding(true)}
      >
        <Icon name="plus" />
        <span>{t.common.add}</span>
        <span className="menu-hint">›</span>
      </button>
      <div className="menu-sep" role="separator" />
      <div className="fab-row">
        <button type="button" title={t.dial.undoHint} disabled={!session.nextUndo} onClick={undo}>
          <Icon name="undo" />
          <span>{t.dial.undo}</span>
        </button>
        <button type="button" title={t.dial.redoHint} disabled={!session.nextRedo} onClick={redo}>
          <Icon name="redo" />
          <span>{t.dial.redo}</span>
        </button>
      </div>
    </div>
  );
}

/** Bouton rond en bas à droite : modes, lieu, ajout, annulation. Les outils du mode Modifier sont contre lui. */
export function ActionButton() {
  const editing = useUi((s) => s.mode === 'edit');
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  useClickAway(wrap, open, close);
  const title = t.dial.title(editing ? t.dial.edit : t.dial.browse);
  return (
    <div className="fab-zone">
      {editing && <ToolRow />}
      <div
        className="fab-wrap"
        ref={wrap}
        onKeyDown={(e) => {
          if (e.key !== 'Escape' || !open) return;
          e.preventDefault();
          e.stopPropagation();
          close();
        }}
      >
        {open && <Dial editing={editing} onClose={close} />}
        <button
          type="button"
          className={'fab' + (editing ? ' modifying' : '')}
          aria-expanded={open}
          aria-haspopup="menu"
          aria-label={title}
          title={title}
          onClick={() => setOpen(!open)}
        >
          <Icon name={open ? 'close' : editing ? 'pencil' : 'plus'} />
        </button>
      </div>
    </div>
  );
}
