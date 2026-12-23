// Fiche d'un type sans formulaire à lui : ses champs sont ceux que décrit le registre des types.

import { useState } from 'react';
import type { FieldValue } from '../../domain/document';
import { hasTime, toDate } from '../../domain/dates';
import { cleanFields, typeOf, type FieldDefinition } from '../../domain/item-types';
import { fieldLabels, t } from '../../messages/fr';
import { useItemForm, type Fields } from './ItemForms';
import type { Subject } from './presence';
import { Shell, useDirty } from './Shell';

const INPUT_TYPES: Partial<Record<FieldDefinition['kind'], string>> = {
  phone: 'tel',
  email: 'email',
  date: 'date',
  number: 'number',
};
const DEFAULT_TIME = 'T09:00';

/** Passe une date d'une journée entière à une heure, et inversement. */
const setAllDay = (date: string, allDay: boolean) =>
  !date ? '' : allDay ? date.slice(0, 10) : hasTime(date) ? date : date + DEFAULT_TIME;

/** « 45,76 » ou « 45.76 » ; un texte illisible reste tel quel, et sera refusé. */
const readNumber = (text: string): FieldValue => {
  const value = Number(text.replace(',', '.'));
  return Number.isFinite(value) ? value : text;
};

export function CardForm({ type, subject }: { type: string; subject: Subject }) {
  const form = useItemForm(type, subject);
  const { item } = form;
  const definition = typeOf(type)!;
  const inputs = definition.fields.filter(({ kind, internal }) => kind !== 'markdown' && !internal);
  const typed = inputs.filter(({ kind }) => kind !== 'relation');
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(typed.map(({ key }) => [key, String(item?.fields[key] ?? '')])),
  );
  const [wrong, setWrong] = useState<string | null>(null);
  const timed = typed.filter(({ time }) => time);
  const [allDay, setAllDays] = useState(() => {
    const given = timed.map(({ key }) => values[key]).filter(Boolean);
    return given.length > 0 && !given.some(hasTime);
  });
  const dirty = useDirty({ ...form.state, values });

  function toggleAllDay(next: boolean) {
    setAllDays(next);
    setValues((all) => ({
      ...all,
      ...Object.fromEntries(timed.map(({ key }) => [key, setAllDay(all[key], next)])),
    }));
  }

  function save(): boolean {
    const fields: Fields = Object.fromEntries(
      typed.map(({ key, kind }) => {
        const text = values[key].trim();
        return [key, !text ? null : kind === 'number' ? readNumber(text) : text];
      }),
    );
    const filled = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== null));
    const checked = cleanFields(definition, filled, true);
    if (!checked.ok) {
      setWrong(checked.field);
      form.fail(t.card.badField(fieldLabels[checked.field] ?? checked.field));
      form.setInvalid(false); // c'est un autre champ que le titre
      return false;
    }
    const { start, end } = values;
    if (start && end && toDate(end) < toDate(start)) {
      setWrong('end');
      form.fail(t.card.endBeforeStart);
      form.setInvalid(false);
      return false;
    }
    if (type !== 'note' && !form.title.trim() && !definition.defaultTitle?.(checked.fields))
      return form.fail(t.card.nameMissing);
    return form.save(checked.ok ? fields : {});
  }

  const input = ({ key, kind, time }: FieldDefinition) => (
    <label key={key}>
      {fieldLabels[key] ?? key}
      <input
        type={kind === 'date' && time && !allDay ? 'datetime-local' : (INPUT_TYPES[kind] ?? 'text')}
        step={kind === 'number' ? 'any' : undefined}
        value={values[key]}
        placeholder={kind === 'url' ? 'https://…' : undefined}
        aria-invalid={wrong === key || undefined}
        autoComplete="off"
        onChange={(e) => {
          const { value } = e.target;
          setValues((all) => ({ ...all, [key]: value }));
          setWrong(null);
        }}
      />
    </label>
  );

  return (
    <Shell
      {...form.shell}
      dirty={dirty}
      onSave={save}
      tabs={{
        main: (
          <>
            {form.titleField}
            {timed.length > 0 && (
              <label className="check">
                <input type="checkbox" checked={allDay} onChange={(e) => toggleAllDay(e.target.checked)} />
                {t.card.allDay}
              </label>
            )}
            {inputs.map((field) => {
              if (field.kind !== 'relation') return input(field);
              // « Liés » vaut pour tous les types : il est avec les champs communs.
              return field.key === 'related' ? null : <div key={field.key}>{form.linkField(field.key)}</div>;
            })}
            {form.sharedFields}
          </>
        ),
        look: form.lookTab,
        shape: form.shapeTab,
      }}
    />
  );
}
