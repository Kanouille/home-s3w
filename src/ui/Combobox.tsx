// Champ à suggestions : on tape, on choisit. Sert aux tags et aux relations.

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { t } from '../messages/fr';

export interface Option {
  ref: string;
  label: string;
  detail?: string;
}

interface ComboboxProps {
  label: string;
  autoFocus?: boolean;
  /** Suggestions pour le texte saisi. */
  options: (text: string) => Option[];
  /** Ce que désigne un mot tapé puis laissé là ; undefined : rien, il est effacé. */
  resolve: (text: string) => string | undefined;
  onPick: (ref: string) => void;
  /** Retour arrière dans le champ vide. */
  onErase?: () => void;
}

export function Combobox({ label, autoFocus, options: suggest, resolve, onPick, onErase }: ComboboxProps) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const options = open ? suggest(text) : [];
  const list = useRef<HTMLUListElement>(null);
  // Le corps d'une fiche défile : la liste doit y rester visible.
  useEffect(() => {
    list.current?.scrollIntoView({ block: 'nearest' });
  }, [options.length]);
  // Champ vide : rien n'est présélectionné, Entrée garde son rôle dans la fiche.
  const current = text.trim() ? Math.min(Math.max(active, 0), options.length - 1) : active;

  function pick(ref: string | undefined) {
    if (ref) onPick(ref);
    setText('');
    setActive(-1);
  }

  function leave() {
    setOpen(false);
    if (text.trim()) pick(resolve(text));
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') setActive(Math.min(options.length - 1, current + 1));
    else if (e.key === 'ArrowUp') setActive(Math.max(0, current - 1));
    else if (e.key === 'Enter' && options[current]) pick(options[current].ref);
    else if (e.key === 'Enter' && text.trim()) setText('');
    else if (e.key === ',' && text.trim()) leave();
    else if (e.key === 'Escape' && text) setText('');
    else if (e.key === 'Backspace' && !text && onErase) onErase();
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  return (
    <span className="term-input">
      <input
        type="text"
        value={text}
        placeholder={label}
        aria-label={label}
        role="combobox"
        aria-expanded={options.length > 0}
        aria-controls={listId}
        aria-activedescendant={options[current] ? `${listId}-${current}` : undefined}
        autoComplete="off"
        autoFocus={autoFocus}
        onFocus={() => setOpen(true)}
        onBlur={leave}
        onKeyDown={onKeyDown}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setActive(0);
        }}
      />
      {options.length > 0 && (
        <ul ref={list} id={listId} role="listbox" aria-label={t.tags.suggestions}>
          {options.map(({ ref, label: name, detail }, i) => (
            <li
              key={ref}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === current}
              onPointerEnter={() => setActive(i)}
              onMouseDown={(e) => e.preventDefault()} // le champ garde le focus
              onClick={() => pick(ref)}
            >
              <span>{name}</span>
              {detail && <span className="muted">{detail}</span>}
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}
