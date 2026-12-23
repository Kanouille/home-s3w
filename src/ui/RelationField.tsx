import type { Id, SeuilDocument } from '../domain/document';
import type { FieldDefinition } from '../domain/item-types';
import { fold } from '../domain/text';
import { relationLabels, t } from '../messages/fr';
import { typeName } from '../state/actions';
import { useDoc } from '../state/document';
import { isNewRelation, linkable, relationFor, relationName, type RelationRef } from '../state/relations';
import { Combobox, type Option } from './Combobox';
import { Icon } from './Icon';

const MAX_OPTIONS = 6;

function optionsFor(
  items: SeuilDocument['items'],
  field: FieldDefinition,
  text: string,
  chosen: readonly RelationRef[],
  selfId?: Id,
): Option[] {
  const query = fold(text);
  // Parmi tous les éléments, les premiers venus n'aident pas : il faut un début de nom.
  if (!query && !field.relatesTo) return [];
  const rank = (title: string) => (fold(title).startsWith(query) ? 0 : 1);
  const found = linkable(items, field, selfId)
    .filter(({ id, title }) => !chosen.includes(id) && fold(title).includes(query))
    .sort((a, b) => rank(a.title) - rank(b.title) || a.title.localeCompare(b.title, 'fr'))
    .slice(0, MAX_OPTIONS)
    .map(({ id, title, type }) => ({
      ref: id,
      label: title || t.common.untitled,
      detail: field.relatesTo ? undefined : typeName(type),
    }));
  const ref = query ? relationFor(items, field, text, selfId) : undefined;
  return ref && isNewRelation(ref) && !chosen.includes(ref)
    ? [...found, { ref, label: t.card.createLinked(typeName(field.relatesTo!), text.trim()) }]
    : found;
}

interface RelationFieldProps {
  field: FieldDefinition;
  value: RelationRef[];
  onChange: (refs: RelationRef[]) => void;
  /** Élément de la fiche : il ne se lie pas à lui-même. */
  selfId?: Id;
}

/** Champ d'une fiche qui désigne d'autres éléments. */
export function RelationField({ field, value, onChange, selfId }: RelationFieldProps) {
  const { items } = useDoc();
  const label = relationLabels[field.key][0];
  return (
    <div className="tag-field" role="group" aria-label={label}>
      <span>{label}</span>
      <span className="chips">
        {value.map((ref) => {
          const name = relationName(items, ref);
          if (name === undefined) return null;
          return (
            <span key={ref} className={'chip' + (isNewRelation(ref) ? ' new' : '')}>
              <span title={isNewRelation(ref) ? t.tags.newHint : undefined}>{name || t.common.untitled}</span>
              <button
                type="button"
                className="chip-remove"
                aria-label={t.tags.take(name)}
                title={t.tags.take(name)}
                onClick={() => onChange(value.filter((other) => other !== ref))}
              >
                <Icon name="close" size={11} />
              </button>
            </span>
          );
        })}
        <Combobox
          label={field.relatesTo ? t.card.linkTyped[field.relatesTo] : t.card.link}
          options={(text) => optionsFor(items, field, text, value, selfId)}
          resolve={(text) => {
            const ref = relationFor(items, field, text, selfId);
            return ref && !value.includes(ref) ? ref : undefined;
          }}
          onPick={(ref) => onChange([...value, ref])}
          onErase={() => onChange(value.slice(0, -1))}
        />
      </span>
    </div>
  );
}
