import { Fragment, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { t } from '../../messages/fr';
import { useDoc } from '../../state/document';
import { openDialog } from '../../state/ui';
import { Icon } from '../Icon';
import { filterEntries, type Entry } from './filter-entries';
import { allEntries } from './palette-entries';

const PAGE = 8;
const howOf = (e: KeyboardEvent | MouseEvent) => ({ newTab: e.ctrlKey || e.metaKey, reveal: e.altKey });

/** Tout chercher (Ctrl+K) : éléments, lieux et actions, où que l'on soit. */
export function Palette() {
  const doc = useDoc();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const all = useMemo(() => allEntries(doc), [doc]);
  const { shown, hidden } = useMemo(() => filterEntries(all, query), [all, query]);

  function run(entry: Entry | undefined, how: Parameters<Entry['run']>[0]) {
    if (!entry) return;
    openDialog(null); // d'abord : l'action peut ouvrir une autre fenêtre
    entry.run(how);
  }

  function select(index: number) {
    setSelected(index);
    list.current?.querySelector(`#pal-${index}`)?.scrollIntoView({ block: 'nearest' });
  }

  function onKeyDown(e: KeyboardEvent) {
    const { length } = shown;
    if (e.key === 'ArrowDown') select((selected + 1) % length);
    else if (e.key === 'ArrowUp') select((selected - 1 + length) % length);
    else if (e.key === 'PageDown') select(Math.min(selected + PAGE, length - 1));
    else if (e.key === 'PageUp') select(Math.max(selected - PAGE, 0));
    else if (e.key === 'Enter') run(shown[selected], howOf(e));
    else return;
    e.preventDefault();
  }

  return (
    <div className="palette" onKeyDown={onKeyDown}>
      <div className="palette-input">
        <Icon name="search" size={18} />
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelected(0);
          }}
          placeholder={t.palette.placeholder}
          aria-label={t.palette.placeholder}
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-list"
          aria-activedescendant={`pal-${selected}`}
          autoComplete="off"
          autoFocus
        />
        <kbd>{t.status.escape}</kbd>
      </div>
      <ul id="palette-list" ref={list} className="palette-list" role="listbox" aria-label={t.palette.results}>
        {shown.map((entry, i) => {
          const title = entry.section !== shown[i - 1]?.section && t.palette.sections[entry.section];
          return (
            <Fragment key={entry.id}>
              {title && (
                <li className="palette-sec" role="presentation">
                  {title}
                </li>
              )}
              <li
                id={`pal-${i}`}
                role="option"
                aria-selected={i === selected}
                className={i === selected ? 'current' : undefined}
                onPointerMove={() => i !== selected && setSelected(i)}
                onClick={(e) => run(entry, howOf(e))}
              >
                <Icon name={entry.icon} />
                <span className="pal-label">{entry.label}</span>
                {entry.detail && <span className="pal-detail">{entry.detail}</span>}
                {entry.hint && <kbd>{entry.hint}</kbd>}
              </li>
            </Fragment>
          );
        })}
      </ul>
      <p className="palette-foot">
        <span>
          <kbd>↑</kbd>
          <kbd>↓</kbd> {t.palette.choose}
        </span>
        <span>
          <kbd>{t.palette.enter}</kbd> {t.palette.open}
        </span>
        <span>
          <kbd>Ctrl</kbd>+<kbd>{t.palette.enter}</kbd> {t.palette.newTab}
        </span>
        <span>
          <kbd>Alt</kbd>+<kbd>{t.palette.enter}</kbd> {t.palette.reveal}
        </span>
        {hidden > 0 && <span className="muted">{t.palette.more(hidden)}</span>}
      </p>
    </div>
  );
}
