// Fenêtre d'un élément : ce qu'il montre en propre, ses informations, ses relations et ses notes. Une
// note n'est que son texte. Titre et texte s'écrivent ici et s'enregistrent en fermant ; le reste se
// modifie dans le volet.

import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useImageSource } from '../../browser/images';
import type { Cell, Id, Item } from '../../domain/document';
import { MAX_TITLE, typeOf } from '../../domain/item-types';
import { firstLine } from '../../domain/markdown';
import { instancesOf, placementsIn } from '../../domain/placements';
import { clip } from '../../domain/text';
import { t } from '../../messages/fr';
import { call, goToTerm, openCard, reveal, run, runAll, typeName } from '../../state/actions';
import { getDoc, useDoc } from '../../state/document';
import { factsOf, relationGroups } from '../../state/facts';
import { flash, herePlace, openPanel } from '../../state/ui';
import { Icon } from '../Icon';
import { typeIcon } from '../menu-items';
import { TagChips } from '../TagField';
import { EmbedView, FeedView } from './CardViews';
import { closeDialog, Modal } from './Modal';

const MarkdownEditor = lazy(() => import('../markdown/MarkdownEditor'));

const MAX_BODY = typeOf('note')!.fields.find(({ key }) => key === 'body')!.max!;

interface Text {
  title: string;
  body: string;
}
const textOf = (item: Item | undefined): Text => ({
  title: item?.title ?? '',
  body: String(item?.fields.body ?? ''),
});

/** Où créer une note, et avec quels tags. */
interface Draft {
  placeId: Id;
  at?: Cell;
  tags?: Id[];
}

function createNote({ placeId: wanted, at, tags = [] }: Draft, { title, body }: Text): Id | undefined {
  const { places, homeId, terms } = getDoc();
  const placeId = places[wanted] ? wanted : homeId; // supprimé pendant l'écriture
  const fields: Record<string, string> = body.trim() ? { body } : {};
  const items = [{ type: 'note', title, fields, tags: tags.filter((id) => terms[id]) }];
  const created = run('item.create', { placeId, at, items })?.created[0];
  if (created) flash(t.card.noteAdded(places[placeId].name) + t.common.undoHint, 4000);
  return created?.itemId;
}

function updateText(item: Item, before: Text, { title, body }: Text): boolean {
  // Un titre tiré de la première ligne continue de la suivre.
  const follows =
    item.type === 'note' && title === before.title && title === clip(firstLine(before.body), MAX_TITLE);
  const change = {
    id: item.id,
    ...((follows || title !== before.title) && { title: follows ? '' : title }),
    ...(body !== before.body && { fields: { body: body.trim() ? body : null } }),
  };
  if (!runAll([call('item.update', { items: [change] })])) return false;
  flash(t.card.saved(getDoc().items[item.id].title || t.common.untitled) + t.common.undoHint, 3000);
  return true;
}

/** Titre et texte en cours d'écriture. commit les enregistre ; faux si c'est impossible. */
function useCardText(initialId: Id | undefined, draft: Draft | undefined) {
  const [itemId, setItemId] = useState(initialId);
  const item = useDoc().items[itemId ?? ''] as Item | undefined;
  const { title, body } = textOf(item);
  const [text, setText] = useState<Text>({ title, body });
  const live = useRef({ itemId, text, saved: { title, body } });
  live.current.text = text;

  // Après un enregistrement, ou un changement fait ailleurs : suivre, sans perdre ce qui est en cours.
  useEffect(() => {
    const { saved } = live.current;
    live.current.saved = { title, body };
    setText((now) => ({
      title: now.title === saved.title ? title : now.title,
      body: now.body === saved.body ? body : now.body,
    }));
  }, [title, body]);

  function commit(): boolean {
    const { itemId: id, text: now, saved } = live.current;
    if (now.title === saved.title && now.body === saved.body) return true;
    if (now.body.length > MAX_BODY) {
      flash(t.card.tooLong(MAX_BODY), 8000);
      return false;
    }
    if (id) {
      const current = getDoc().items[id] as Item | undefined;
      if (current && !updateText(current, saved, now)) return false;
    } else if (draft && (now.title.trim() || now.body.trim())) {
      const created = createNote(draft, now);
      if (!created) return false;
      live.current.itemId = created;
      setItemId(created);
    }
    live.current.saved = now;
    return true;
  }
  const latest = useRef(commit);
  latest.current = commit;
  // Quitter l'onglet, ou fermer la fenêtre par un autre chemin, enregistre aussi.
  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && latest.current();
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      latest.current();
    };
  }, []);
  return { item, text, setText, commit, currentId: () => live.current.itemId };
}

const RAW_KEY = 'seuil-raw-markdown';
/** Affichage choisi, retenu d'une fois sur l'autre. */
function useRaw() {
  const [raw, setRaw] = useState(() => {
    try {
      return localStorage.getItem(RAW_KEY) === '1';
    } catch {
      return false;
    }
  });
  const choose = (next: boolean) => {
    setRaw(next);
    try {
      localStorage.setItem(RAW_KEY, next ? '1' : '0');
    } catch {
      // Stockage refusé : le choix ne vaut que pour cette fenêtre.
    }
  };
  return [raw, choose] as const;
}

function Facts({ item }: { item: Item }) {
  const facts = factsOf(item);
  if (!facts.length) return null;
  return (
    <dl className="facts">
      {facts.map(({ key, label, text, href }) => (
        <div key={key}>
          <dt>{label}</dt>
          <dd>
            {href ? (
              <a href={href} {...(/^https?:/.test(href) && { target: '_blank', rel: 'noopener noreferrer' })}>
                {text}
              </a>
            ) : (
              text
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Éléments liés : le nom ouvre leur fiche, la flèche y mène dans l'espace. */
function Relations({ item, leave }: { item: Item; leave: (then: () => void) => void }) {
  const doc = useDoc();
  return relationGroups(doc.items, item).map(({ label, items }) => (
    <section key={label} className="relations">
      <h3>{label}</h3>
      <ul>
        {items.map(({ id, type, title }) => {
          const name = title || t.common.untitled;
          return (
            <li key={id}>
              <button type="button" onClick={() => leave(() => openCard(id))}>
                <Icon name={typeIcon(type)} size={14} /> <span>{name}</span>
              </button>
              <button
                type="button"
                className="icon-btn"
                title={t.card.reveal(name)}
                aria-label={t.card.reveal(name)}
                onClick={() =>
                  leave(() => {
                    closeDialog();
                    reveal(instancesOf(doc, { kind: 'item', id })[0]);
                  })
                }
              >
                <Icon name="arrow" size={14} />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  ));
}

function Picture({ item: { type, image, fields, title } }: { item: Item }) {
  const source = useImageSource(
    (type === 'photo' ? fields.source : type === 'link' ? fields.preview : image) as string | undefined,
  );
  return source && <img className="card-image" src={source} alt={title} />;
}

/** Ouvre le volet de l'élément : par sa présence dans ce lieu, sinon par une autre. */
function edit(itemId: Id) {
  const doc = getDoc();
  const placement =
    placementsIn(doc, herePlace()).find(({ target }) => target.id === itemId) ??
    instancesOf(doc, { kind: 'item', id: itemId })[0];
  closeDialog();
  if (placement) openPanel({ kind: 'placement', id: placement.id });
}

/** itemId : l'élément ouvert ; draft : une note qui n'existe pas encore. */
export function CardDialog({ itemId, draft }: { itemId?: Id; draft?: Draft }) {
  const { item, text, setText, commit, currentId } = useCardText(itemId, draft);
  const [raw, setRaw] = useRaw();
  const type = item?.type ?? 'note';
  const isNote = type === 'note';
  const leave = (then: () => void) => {
    if (commit()) then();
  };
  const close = () => leave(closeDialog);
  if (!item && !draft) return null;

  return (
    <Modal
      className={`rich-panel card${type === 'embed' ? ' embed' : ''}${isNote ? ' note' : ''}`}
      onCancel={close}
    >
      <header>
        <Icon name={typeIcon(type)} />
        <input
          className="card-title"
          value={text.title}
          maxLength={MAX_TITLE}
          placeholder={isNote ? t.editor.fields.note.title : t.card.title}
          aria-label={t.card.title}
          autoComplete="off"
          onChange={(e) => {
            const title = e.target.value;
            setText((now) => ({ ...now, title }));
          }}
        />
        <span className="muted">{typeName(type)}</span>
        {(item || text.title.trim() || text.body.trim()) && (
          <button type="button" onClick={() => leave(() => edit(currentId()!))}>
            {t.actions.edit}
          </button>
        )}
        <button type="button" className="primary" title={t.card.closeHint} onClick={close} data-autofocus>
          {t.common.close}
        </button>
      </header>
      {item && (
        <>
          {item.tags.length > 0 && (
            <TagChips
              refs={item.tags}
              onOpen={(termId) =>
                leave(() => {
                  closeDialog();
                  goToTerm(termId);
                })
              }
            />
          )}
          {type === 'feed' && <FeedView url={String(item.fields.url)} />}
          {type === 'embed' && <EmbedView item={item} />}
          <div className="card-sheet">
            <Picture item={item} />
            {type !== 'embed' && type !== 'feed' && <Facts item={item} />}
          </div>
          <Relations item={item} leave={leave} />
        </>
      )}
      <section className="card-notes">
        <div className="card-notes-head">
          <h3>{isNote ? '' : t.card.notes}</h3>
          <span className="segmented" role="group" aria-label={t.card.display}>
            {[false, true].map((mode) => (
              <button
                key={String(mode)}
                type="button"
                className={raw === mode ? 'current' : undefined}
                aria-pressed={raw === mode}
                title={mode ? t.card.rawHint : undefined}
                onClick={() => setRaw(mode)}
              >
                {mode ? t.card.raw : t.card.formatted}
              </button>
            ))}
          </span>
        </div>
        <Suspense fallback={<p className="muted">…</p>}>
          <MarkdownEditor
            value={text.body}
            onChange={(body) => setText((now) => ({ ...now, body }))}
            raw={raw}
            placeholder={isNote ? t.card.writeNote : t.card.writeNotes}
            autoFocus={!!draft}
          />
        </Suspense>
      </section>
    </Modal>
  );
}
