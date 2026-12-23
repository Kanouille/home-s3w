// Saisie et affichage des tags : suggestions du thésaurus, pastilles cliquables.

import type { ReactNode } from 'react';
import type { Id, SeuilDocument } from '../domain/document';
import { fold } from '../domain/text';
import { t } from '../messages/fr';
import { goToTerm } from '../state/actions';
import { useDoc } from '../state/document';
import { isNewTag, tagFor, tagLabel, type TagRef } from '../state/tags';
import { Combobox, type Option } from './Combobox';
import { Icon } from './Icon';

const MAX_OPTIONS = 6;

/** Termes qui répondent au texte saisi, ceux qui commencent par lui d'abord ; puis, si permis, un terme neuf. */
function optionsFor(
  terms: SeuilDocument['terms'],
  text: string,
  exclude: ReadonlySet<TagRef>,
  allowNew: boolean,
): Option[] {
  const query = fold(text);
  const found = Object.values(terms).flatMap((term) => {
    if (exclude.has(term.id)) return [];
    const word = [term.label, ...term.synonyms].find((w) => fold(w).includes(query));
    if (word === undefined) return [];
    const parents = term.broader.map((id) => terms[id].label).join(', ');
    const detail = word === term.label ? parents : t.tags.synonymOf(word);
    return [{ ref: term.id, label: term.label, detail, starts: fold(word).startsWith(query) }];
  });
  found.sort((a, b) => Number(b.starts) - Number(a.starts) || a.label.localeCompare(b.label, 'fr'));
  const options: Option[] = found.slice(0, MAX_OPTIONS);
  const ref = tagFor(terms, text);
  if (allowNew && query && isNewTag(ref) && !exclude.has(ref))
    options.push({ ref, label: t.tags.create(text.trim()) });
  return options;
}

interface TermInputProps {
  label: string;
  /** Termes qu'on ne propose pas. */
  exclude: ReadonlySet<TagRef>;
  /** Un mot inconnu peut devenir un terme. */
  allowNew?: boolean;
  autoFocus?: boolean;
  onPick: (ref: TagRef) => void;
  /** Retour arrière dans le champ vide. */
  onErase?: () => void;
}

export function TermInput({ label, exclude, allowNew = false, autoFocus, onPick, onErase }: TermInputProps) {
  const { terms } = useDoc();
  return (
    <Combobox
      label={label}
      autoFocus={autoFocus}
      options={(text) => optionsFor(terms, text, exclude, allowNew)}
      // Un mot tapé puis laissé là compte aussi, s'il désigne quelque chose.
      resolve={(text) => {
        const ref = tagFor(terms, text);
        return !exclude.has(ref) && (allowNew || !isNewTag(ref)) ? ref : undefined;
      }}
      onPick={onPick}
      onErase={onErase}
    />
  );
}

interface ChipsProps {
  refs: readonly TagRef[];
  /** Clic sur une pastille ; par défaut, ouvre le lieu du terme. */
  onOpen?: (termId: Id) => void;
  onRemove?: (ref: TagRef) => void;
  /** Champ de saisie, à la suite des pastilles. */
  children?: ReactNode;
}

export function TagChips({ refs, onOpen = goToTerm, onRemove, children }: ChipsProps) {
  const { terms } = useDoc();
  return (
    <span className="chips">
      {refs.map((ref) => {
        const label = tagLabel(terms, ref);
        if (!label) return null;
        return (
          <span key={ref} className={'chip' + (isNewTag(ref) ? ' new' : '')}>
            {isNewTag(ref) ? (
              <span title={t.tags.newHint}>{label}</span>
            ) : (
              <button type="button" title={t.tags.open(label)} onClick={() => onOpen(ref)}>
                {label}
              </button>
            )}
            {onRemove && (
              <button
                type="button"
                className="chip-remove"
                aria-label={t.tags.take(label)}
                title={t.tags.take(label)}
                onClick={() => onRemove(ref)}
              >
                <Icon name="close" size={11} />
              </button>
            )}
          </span>
        );
      })}
      {children}
    </span>
  );
}

/** Champ « Tags » d'une fiche. Un mot nouveau devient un terme à l'enregistrement. */
export function TagField({ value, onChange }: { value: TagRef[]; onChange: (refs: TagRef[]) => void }) {
  return (
    <div className="tag-field" role="group" aria-label={t.tags.title}>
      <span>{t.tags.title}</span>
      <TagChips refs={value} onRemove={(ref) => onChange(value.filter((other) => other !== ref))}>
        <TermInput
          label={t.tags.add}
          exclude={new Set(value)}
          allowNew
          onPick={(ref) => onChange([...value, ref])}
          onErase={() => onChange(value.slice(0, -1))}
        />
      </TagChips>
    </div>
  );
}
