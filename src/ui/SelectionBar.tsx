import { useRef, useState } from 'react';
import type { Id } from '../domain/document';
import { targetOf } from '../domain/placements';
import { termOf } from '../domain/tag-places';
import { t } from '../messages/fr';
import {
  cutSelection,
  removeSelection,
  selectionContent,
  sendSelection,
  storedIds,
  tagObjects,
  targetsOf,
  untagObjects,
  type PoseAs,
} from '../state/actions';
import { useView } from '../state/document';
import { placeOf, setSelection, useUi } from '../state/ui';
import { ConfirmButton } from './ConfirmButton';
import { Icon, type IconName } from './Icon';
import { useClickAway } from './Menu';
import { SendPicker } from './SendPicker';
import { TagChips, TermInput } from './TagField';

const SENDS: [PoseAs, IconName][] = [
  ['move', 'door'],
  ['alias', 'alias'],
  ['shortcut', 'arrow'],
];

/** Tags portés par au moins un objet sélectionné, et ajout d'un tag à tous. */
function TagPicker({ selection }: { selection: Id[] }) {
  const doc = useView();
  const targets = targetsOf(selection);
  const used = [...new Set(targets.flatMap((target) => targetOf(doc, target)?.tags ?? []))];
  const everywhere = used.filter((id) => targets.every((target) => targetOf(doc, target)?.tags.includes(id)));
  return (
    <div className="bar-pop tag-field">
      <p className="send-title">{t.selection.tagsTitle(targets.length)}</p>
      <TagChips refs={used} onRemove={(id) => untagObjects(targets, id)} />
      <TermInput
        label={t.tags.add}
        exclude={new Set(everywhere)}
        allowNew
        autoFocus
        onPick={(ref) => tagObjects(targets, [ref])}
      />
    </div>
  );
}

/** Actions sur les éléments sélectionnés, en haut de l'écran. */
export function SelectionBar() {
  const selection = useUi((s) => s.selection);
  const termId = useUi((s) => termOf(placeOf(s.trail)));
  const [open, setOpen] = useState<PoseAs | 'tags' | null>(null);
  const bar = useRef<HTMLElement>(null);
  useClickAway(bar, open === 'tags', () => setOpen(null));
  if (!selection.length) return null;

  const toggle = (panel: PoseAs | 'tags') => setOpen(open === panel ? null : panel);
  const content = selectionContent(selection);
  const remove = termId ? t.selection.untag : t.common.delete;
  return (
    <section
      ref={bar}
      className="selection-bar"
      aria-label={t.selection.title}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return;
        e.preventDefault();
        e.stopPropagation();
        setOpen(null);
      }}
    >
      <div className="selection-actions">
        <button
          type="button"
          className="tray-unsel"
          title={t.selection.clear}
          onClick={() => setSelection([])}
        >
          {t.basket.selected(selection.length)}
          <Icon name="close" size={12} />
        </button>
        {SENDS.map(([as, icon]) => (
          <button
            key={as}
            type="button"
            aria-expanded={open === as}
            title={t.selection.sendHints[as]}
            onClick={() => toggle(as)}
          >
            <Icon name={icon} size={14} /> {t.selection.sends[as]}
          </button>
        ))}
        <button type="button" title={t.selection.cutHint} onClick={cutSelection}>
          <Icon name="scissors" size={14} /> {t.actions.cut}
        </button>
        <button type="button" aria-expanded={open === 'tags'} onClick={() => toggle('tags')}>
          <Icon name="tag" size={14} /> {t.tags.title}
        </button>
        {content ? (
          <ConfirmButton
            label={remove}
            confirm={t.actions.confirmContent(content)}
            onConfirm={removeSelection}
          />
        ) : (
          <button type="button" className="danger" onClick={removeSelection}>
            {remove}
          </button>
        )}
      </div>
      {open === 'tags' && <TagPicker selection={selection} />}
      {open && open !== 'tags' && (
        <SendPicker
          key={open}
          title={t.selection.sendTitles[open](selection.length)}
          ids={storedIds(selection)}
          container={bar}
          onClose={() => setOpen(null)}
          onPick={(placeId) => {
            setOpen(null);
            sendSelection(placeId, open);
          }}
        />
      )}
    </section>
  );
}
