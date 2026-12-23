// Le thésaurus : à gauche l'arbre des termes, à droite la fiche du terme choisi. Chaque changement
// s'applique tout de suite, et s'annule comme les autres.

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Id, SeuilDocument, Term } from '../../domain/document';
import { countTagged } from '../../domain/tag-places';
import { fold } from '../../domain/text';
import { ancestorsOf, narrowerOf, topTerms, withNarrower } from '../../domain/thesaurus';
import { t } from '../../messages/fr';
import { goToTerm, run, transact, undo } from '../../state/actions';
import { getDoc, session, useDoc, useView } from '../../state/document';
import { createTags, tagFor, isNewTag, type TagRef } from '../../state/tags';
import { useUi } from '../../state/ui';
import { ConfirmButton } from '../ConfirmButton';
import { Icon } from '../Icon';
import { TagChips, TermInput } from '../TagField';
import { closeDialog, Modal } from './Modal';

type Terms = SeuilDocument['terms'];
const byLabel = (a: Term, b: Term) => a.label.localeCompare(b.label, 'fr');

/** Termes à lister : l'arbre, ou les réponses à la recherche. Un terme à deux parents y est deux fois. */
function rowsOf(terms: Terms, query: string): { term: Term; depth: number; key: string }[] {
  const wanted = fold(query);
  if (wanted)
    return Object.values(terms)
      .filter(({ label, synonyms }) => [label, ...synonyms].some((word) => fold(word).includes(wanted)))
      .sort(byLabel)
      .map((term) => ({ term, depth: 0, key: term.id }));
  const children = new Map<Id, Term[]>();
  for (const term of Object.values(terms).sort(byLabel))
    for (const parent of term.broader) children.set(parent, [...(children.get(parent) ?? []), term]);
  const walk = (list: Term[], depth: number, path: string): ReturnType<typeof rowsOf> =>
    list.flatMap((term) => {
      const key = `${path}/${term.id}`;
      return [{ term, depth, key }, ...walk(children.get(term.id) ?? [], depth + 1, key)];
    });
  return walk(topTerms(terms).sort(byLabel), 0, '');
}

interface TextFieldProps {
  label: string;
  value: string;
  multiline?: boolean;
  onCommit: (text: string) => void;
}

/** Enregistré en quittant le champ, par Entrée, ou à la fermeture de la fenêtre. */
function TextField({ label, value, multiline, onCommit }: TextFieldProps) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const commit = () => {
    if (text === value) return;
    onCommit(text);
    // Refusé : le champ reprend ce qui est enregistré.
    if (!multiline) setText(value);
  };
  const latest = useRef(commit);
  latest.current = commit;
  useEffect(() => () => latest.current(), []);
  const props = {
    value: text,
    onBlur: commit,
    onChange: (e: { target: { value: string } }) => setText(e.target.value),
  };
  return (
    <label>
      {label}
      {multiline ? (
        <textarea rows={3} {...props} />
      ) : (
        <input
          type="text"
          autoComplete="off"
          {...props}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit();
          }}
        />
      )}
    </label>
  );
}

function Field({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
  return (
    <div className="tag-field" role="group" aria-label={label}>
      <span title={hint}>{label}</span>
      {children}
    </div>
  );
}

function Synonyms({ term, onChange }: { term: Term; onChange: (words: string[]) => void }) {
  const [text, setText] = useState('');
  const add = () => {
    if (text.trim()) onChange([...term.synonyms, text]);
    setText('');
  };
  return (
    <span className="chips">
      {term.synonyms.map((word) => (
        <span key={word} className="chip">
          <span>{word}</span>
          <button
            type="button"
            className="chip-remove"
            aria-label={t.tags.take(word)}
            onClick={() => onChange(term.synonyms.filter((other) => other !== word))}
          >
            <Icon name="close" size={11} />
          </button>
        </span>
      ))}
      <span className="term-input">
        <input
          type="text"
          value={text}
          placeholder={t.tags.addSynonym}
          aria-label={t.tags.addSynonym}
          autoComplete="off"
          onChange={(e) => setText(e.target.value)}
          onBlur={add}
          onKeyDown={(e) => {
            if (e.key === 'Enter') add();
          }}
        />
      </span>
    </span>
  );
}

interface TermFormProps {
  term: Term;
  onSelect: (termId: Id | null) => void;
}

function TermForm({ term, onSelect }: TermFormProps) {
  const { terms } = useDoc();
  const count = countTagged(useView(), term.id);
  const [target, setTarget] = useState<Id | null>(null);
  const { id } = term;
  const narrower = narrowerOf(terms, id)
    .sort(byLabel)
    .map((child) => child.id);
  const above = ancestorsOf(terms, id);
  const below = withNarrower(terms, id);

  const update = (change: { label?: string; synonyms?: string[]; note?: string }) => {
    // Le champ peut se fermer parce que le terme vient d'être supprimé.
    if (getDoc().terms[id]) run('term.update', { id, ...change });
  };
  /** Relie un terme, créé au besoin, en un seul pas d'annulation. */
  const link = (relation: 'broader' | 'related' | 'narrower') => (ref: TagRef) =>
    void transact((execute) => {
      const [other] = createTags(execute, [ref]);
      if (relation === 'narrower')
        execute('term.update', { id: other, broader: [...(terms[other]?.broader ?? []), id] });
      else execute('term.update', { id, [relation]: [...term[relation], other] });
    });
  const without = (ids: Id[], removed: Id) => ids.filter((other) => other !== removed);

  return (
    <div className="term-form">
      <TextField label={t.tags.label} value={term.label} onCommit={(label) => update({ label })} />
      <Field label={t.tags.synonyms} hint={t.tags.synonymsHint}>
        <Synonyms term={term} onChange={(synonyms) => update({ synonyms })} />
      </Field>
      <Field label={t.tags.broader} hint={t.tags.broaderHint}>
        <TagChips
          refs={term.broader}
          onOpen={onSelect}
          onRemove={(other) => run('term.update', { id, broader: without(term.broader, other) })}
        >
          <TermInput
            label={t.tags.addTerm}
            allowNew
            exclude={new Set([...below, ...term.broader])}
            onPick={link('broader')}
          />
        </TagChips>
      </Field>
      <Field label={t.tags.narrower} hint={t.tags.narrowerHint}>
        <TagChips
          refs={narrower}
          onOpen={onSelect}
          onRemove={(other) => run('term.update', { id: other, broader: without(terms[other].broader, id) })}
        >
          <TermInput
            label={t.tags.addTerm}
            allowNew
            exclude={new Set([id, ...above, ...narrower])}
            onPick={link('narrower')}
          />
        </TagChips>
      </Field>
      <Field label={t.tags.related} hint={t.tags.relatedHint}>
        <TagChips
          refs={term.related}
          onOpen={onSelect}
          onRemove={(other) => run('term.update', { id, related: without(term.related, other) })}
        >
          <TermInput
            label={t.tags.addTerm}
            allowNew
            exclude={new Set([id, ...term.related])}
            onPick={link('related')}
          />
        </TagChips>
      </Field>
      <TextField
        label={t.tags.note}
        value={term.note ?? ''}
        multiline
        onCommit={(note) => update({ note })}
      />
      <Field label={t.tags.merge} hint={t.tags.mergeHint}>
        {target && terms[target] ? (
          <span className="chips">
            <ConfirmButton
              label={t.tags.mergeInto(term.label, terms[target].label)}
              confirm={t.tags.confirmMerge}
              onConfirm={() => {
                if (run('term.merge', { from: id, into: target }) !== undefined || !getDoc().terms[id])
                  onSelect(target);
              }}
            />
            <button type="button" onClick={() => setTarget(null)}>
              {t.common.cancel}
            </button>
          </span>
        ) : (
          <TermInput label={t.tags.mergeWith} exclude={new Set([id])} onPick={setTarget} />
        )}
      </Field>
      <menu>
        <ConfirmButton
          label={t.tags.delete}
          onConfirm={() => {
            run('term.delete', { id });
            onSelect(null);
          }}
        />
        <span className="spacer" />
        <button
          type="button"
          onClick={() => {
            closeDialog();
            goToTerm(id);
          }}
        >
          <Icon name="door" size={14} /> {t.tags.openPlace(count)}
        </button>
      </menu>
    </div>
  );
}

export function ThesaurusDialog({ termId }: { termId?: Id }) {
  const { terms } = useDoc();
  const view = useView();
  const toast = useUi((s) => s.toast);
  const [chosen, setChosen] = useState<Id | null>(termId ?? null);
  const [query, setQuery] = useState('');
  const rows = useMemo(() => rowsOf(terms, query), [terms, query]);
  const term = chosen ? terms[chosen] : undefined;
  const canCreate = !!query.trim() && isNewTag(tagFor(terms, query));

  function create() {
    const created = run('term.create', { label: query });
    if (!created) return;
    setQuery('');
    setChosen(created.termId);
  }

  return (
    <Modal className="wide thesaurus">
      <header>
        <h2>{t.tags.thesaurus}</h2>
        {/* Les messages habituels s'affichent sous cette fenêtre. */}
        <span className="hint" role="status">
          {toast?.message}
        </span>
        <span className="spacer" />
        <button type="button" title={t.tags.undoHint} disabled={!session.nextUndo} onClick={undo}>
          <Icon name="undo" /> {t.dial.undo}
        </button>
        <button type="button" className="primary" onClick={closeDialog}>
          {t.common.close}
        </button>
      </header>
      <div className="thesaurus-body">
        <section aria-label={t.tags.terms}>
          <form
            className="term-search"
            onSubmit={(e) => {
              e.preventDefault();
              if (canCreate) create();
              else if (rows[0]) setChosen(rows[0].term.id);
            }}
          >
            <input
              type="text"
              value={query}
              placeholder={t.tags.find}
              aria-label={t.tags.find}
              autoComplete="off"
              data-autofocus
              onChange={(e) => setQuery(e.target.value)}
            />
            <button type="submit" disabled={!canCreate}>
              {t.tags.createTerm}
            </button>
          </form>
          <ul className="term-list">
            {rows.map(({ term: { id, label }, depth, key }) => (
              <li key={key} style={{ paddingLeft: depth * 16 }}>
                <button
                  type="button"
                  className={id === chosen ? 'current' : undefined}
                  aria-current={id === chosen || undefined}
                  onClick={() => setChosen(id)}
                >
                  <span className="term-name">{label}</span>
                  <span className="muted">{countTagged(view, id) || ''}</span>
                </button>
              </li>
            ))}
          </ul>
          {!rows.length && <p className="muted">{query.trim() ? t.tags.noTerm : t.tags.empty}</p>}
        </section>
        {term ? (
          <TermForm key={term.id} term={term} onSelect={setChosen} />
        ) : (
          <p className="muted term-form">{t.tags.pick}</p>
        )}
      </div>
    </Modal>
  );
}
