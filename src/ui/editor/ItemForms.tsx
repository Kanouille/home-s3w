// Fiches des éléments, une par type. useItemForm porte ce qu'elles partagent : titre, emplacement,
// apparence, forme, enregistrement. Chaque fiche n'ajoute que ses champs.

import { useState } from 'react';
import { canRunScripts, embedSource, toEmbed } from '../../browser/embeds';
import { askFeedPermission, probeFeed } from '../../browser/feeds';
import { useImageSource } from '../../browser/images';
import { askSitesPermission, fetchAssets } from '../../browser/page-assets';
import type { FieldValue, Item } from '../../domain/document';
import { MAX_TITLE, shapesOf, typeOf } from '../../domain/item-types';
import { linkedIds, relationFields } from '../../domain/relations';
import { hostOf, normalizeUrl } from '../../domain/urls';
import { itemTypes, t } from '../../messages/fr';
import { call, openCard, saveObject, transact, typeName } from '../../state/actions';
import { getDoc, useDoc } from '../../state/document';
import { createRelated, type RelationRef } from '../../state/relations';
import { createTags, type Execute } from '../../state/tags';
import { flash } from '../../state/ui';
import { saveAsset } from '../../storage/asset-storage';
import { Icon } from '../Icon';
import { RelationField } from '../RelationField';
import { Appearance } from './Appearance';
import { LocationSelect } from './controls';
import { removalOf, SharedNotice, usePresence, type PresenceOptions, type Subject } from './presence';
import { Shell, showTab, useDirty } from './Shell';

/** Types dont le titre est un nom, demandé en premier. */
const TITLE_LABELS: Record<string, string> = {
  contact: t.editor.name,
  event: t.editor.title,
  location: t.editor.name,
};

/** null efface un champ. */
export type Fields = Record<string, FieldValue | null>;

const withoutNull = (fields: Fields) =>
  Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== null));

export function useItemForm(type: string, subject: Subject, options?: PresenceOptions) {
  const { placement } = subject;
  const doc = useDoc();
  const item: Item | undefined = placement && doc.items[placement.target.id];
  const definition = typeOf(type);
  const isVolume = definition?.display === 'volume';
  const isBlock = definition?.display === 'block';
  const defaultShape = isVolume ? 'sphere' : isBlock ? 'cube' : 'rectangle';
  const presence = usePresence(subject, item, shapesOf(definition), defaultShape, options);
  const [title, setTitle] = useState(item?.title ?? '');
  const [invalid, setInvalid] = useState(false);
  const linkFields = relationFields(type);
  const [initialLinks] = useState<Record<string, RelationRef[]>>(() =>
    Object.fromEntries(linkFields.map(({ key }) => [key, linkedIds(item, key)])),
  );
  const [links, setLinks] = useState(initialLinks);
  /** Champ d'une relation. */
  const linkField = (key: string) => (
    <RelationField
      field={linkFields.find((field) => field.key === key)!}
      value={links[key]}
      onChange={(refs) => setLinks((all) => ({ ...all, [key]: refs }))}
      selfId={item?.id}
    />
  );
  /** Champs à enregistrer, relations modifiées comprises. */
  const withLinks = (execute: Execute, fields: Fields): Fields => ({
    ...fields,
    ...Object.fromEntries(
      linkFields
        .filter(({ key }) => links[key].join() !== initialLinks[key].join())
        .map((field) => [
          field.key,
          createRelated(execute, field, links[field.key], presence.location, item?.id),
        ]),
    ),
  });
  const titleField = (
    <label>
      {TITLE_LABELS[type] ?? t.editor.title}
      <input
        value={title}
        maxLength={MAX_TITLE}
        placeholder={t.editor.fields[type as keyof typeof t.editor.fields]?.title}
        autoComplete="off"
        autoFocus={!item && type in TITLE_LABELS}
        onChange={(e) => {
          setTitle(e.target.value);
          if (type in TITLE_LABELS) setInvalid(false);
        }}
      />
    </label>
  );
  const sharedFields = (
    <>
      {presence.tagField}
      {linkField('related')}
      <LocationSelect value={presence.location} onChange={presence.setLocation} />
      {placement && <SharedNotice placement={placement} />}
      {item && (
        <button type="button" className="open-card" onClick={() => openCard(item.id)}>
          <Icon name="note" /> {t.card.open}
        </button>
      )}
    </>
  );

  return {
    item,
    presence,
    title,
    setTitle,
    invalid,
    setInvalid,
    state: { ...presence.state, title, links },
    /** Signale un champ à corriger. */
    fail(message: string): false {
      setInvalid(true);
      showTab('main');
      flash(message);
      return false;
    },
    save(fields: Fields, fallbackTitle = ''): boolean {
      const name = title.trim() || fallbackTitle;
      // La fiche a pu rester ouverte pendant une lecture sur le web : l'élément a pu disparaître.
      if (item) {
        if (!getDoc().items[item.id]) return true;
        const calls = (execute: Execute) => [
          call('item.update', { items: [{ id: item.id, title: name, fields: withLinks(execute, fields) }] }),
          ...presence.changes(),
        ];
        return saveObject(calls, { kind: 'item', id: item.id }, presence.initialTags, presence.tags);
      }
      return !!transact((execute) => {
        const all = withoutNull(withLinks(execute, fields));
        const draft = { type, title: name, fields: all, ...presence.creation() };
        const tags = createTags(execute, presence.tags);
        const { location: placeId, cell: at } = presence;
        return execute('item.create', { placeId, at, items: [{ ...draft, tags }] });
      });
    },
    /** Attributs communs de la fiche. */
    shell: {
      title: item ? t.editor.itemTitle(typeName(type), item.title) : (itemTypes[type]?.create ?? type),
      remove: placement && removalOf(placement),
    },
    titleField,
    linkField,
    sharedFields,
    /** Titre, tags, relations et emplacement, sous les champs propres au type. */
    commonFields: (
      <>
        {titleField}
        {sharedFields}
      </>
    ),
    lookTab: (
      <Appearance
        image={isVolume ? 'volume' : isBlock ? 'block' : definition?.portrait ? 'card' : undefined}
        value={presence.style}
        onChange={presence.setStyle}
      />
    ),
    shapeTab: presence.shapeTab,
  };
}

const fieldOf = (item: Item | undefined, key: string) => String(item?.fields[key] ?? '');
const webUrl = (text: string) => {
  const url = normalizeUrl(text);
  return url && /^https?:/.test(url) ? url : null;
};

// ---------- Lien ----------

interface PageAssets {
  icon: string | null;
  preview: string | null;
  fetchedAt: number | null;
}
const NO_ASSETS: PageAssets = { icon: null, preview: null, fetchedAt: null };

interface PageAssetsFieldProps {
  url: string;
  value: PageAssets;
  onChange: (assets: PageAssets) => void;
  onBadUrl: () => void;
}

/** Icône et aperçu tirés de la page du lien. */
function PageAssetsField({ url, value, onChange, onBadUrl }: PageAssetsFieldProps) {
  const [message, setMessage] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const icon = useImageSource(value.icon ?? undefined);
  const preview = useImageSource(value.preview ?? undefined);
  const hasAssets = !!(value.icon || value.preview);

  async function read(address: string, permission: Promise<boolean>) {
    if (!(await permission)) return t.actions.sitesRefused;
    try {
      const found = await fetchAssets(address);
      const missing = found.missing.join(', ');
      if (!found.icon && !found.preview) return t.editor.assetsNothing(missing);
      onChange({
        icon: found.icon ? await saveAsset(found.icon) : value.icon,
        preview: found.preview ? await saveAsset(found.preview) : value.preview,
        fetchedAt: Date.now(),
      });
      return missing ? t.editor.assetsPartial(missing) : null;
    } catch (error) {
      return t.editor.assetsFailed((error as Error).message);
    }
  }

  async function refresh() {
    const address = webUrl(url);
    if (!address) return onBadUrl();
    const permission = askSitesPermission(); // demandée dans le geste du clic
    setReading(true);
    setMessage(t.editor.assetsReading);
    setMessage(await read(address, permission));
    setReading(false);
  }

  return (
    <fieldset className="assets">
      <legend>{t.editor.assets}</legend>
      {hasAssets ? (
        <div className="assets-row">
          {icon && <img src={icon} alt="" className="assets-icon" />}
          {preview && <img src={preview} alt="" className="assets-preview" />}
          {value.fetchedAt && <span className="muted">{t.editor.assetsAt(value.fetchedAt)}</span>}
        </div>
      ) : (
        <p className="muted">{t.editor.assetsNone}</p>
      )}
      {message && (
        <p className="hint" role="status">
          {message}
        </p>
      )}
      <div className="assets-actions">
        <button type="button" onClick={refresh} disabled={reading}>
          {hasAssets ? t.editor.assetsUpdate : t.editor.assetsFetch}
        </button>
        {hasAssets && (
          <button type="button" onClick={() => onChange(NO_ASSETS)}>
            {t.common.remove}
          </button>
        )}
      </div>
    </fieldset>
  );
}

export function LinkForm({ subject }: { subject: Subject }) {
  const form = useItemForm('link', subject);
  const { item } = form;
  const [url, setUrl] = useState(fieldOf(item, 'url'));
  const [assets, setAssets] = useState<PageAssets>({
    icon: fieldOf(item, 'icon') || null,
    preview: fieldOf(item, 'preview') || null,
    fetchedAt: Number(item?.fields.fetchedAt ?? 0) || null,
  });
  const dirty = useDirty({ ...form.state, url, assets });
  const badUrl = () => form.fail(t.editor.badUrl);

  function save() {
    const address = normalizeUrl(url);
    return address ? form.save({ url: address, ...assets }) : badUrl();
  }

  return (
    <Shell
      {...form.shell}
      dirty={dirty}
      onSave={save}
      tabs={{
        main: (
          <>
            <label>
              {t.editor.fields.link.url}
              <input
                value={url}
                placeholder={t.editor.fields.link.placeholder}
                aria-invalid={form.invalid || undefined}
                autoComplete="off"
                autoFocus
                onChange={(e) => {
                  setUrl(e.target.value);
                  form.setInvalid(false);
                }}
              />
            </label>
            {form.commonFields}
          </>
        ),
        look: (
          <>
            {form.lookTab}
            <PageAssetsField url={url} value={assets} onChange={setAssets} onBadUrl={badUrl} />
          </>
        ),
        shape: form.shapeTab,
      }}
    />
  );
}

// ---------- Flux ----------

/** Le flux est lu à l'enregistrement. S'il est illisible, la raison s'affiche ; un second envoi l'enregistre tel quel. */
export function FeedForm({ subject }: { subject: Subject }) {
  const form = useItemForm('feed', subject);
  const [url, setUrl] = useState(fieldOf(form.item, 'url'));
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const dirty = useDirty({ ...form.state, url });

  async function save(): Promise<boolean> {
    const address = webUrl(url);
    if (!address) return form.fail(t.editor.badUrl);
    if (problem || address === fieldOf(form.item, 'url')) return form.save({ url: address });
    const permission = askFeedPermission(address); // demandée dans le geste du clic
    setReading(true);
    const probe = (await permission)
      ? await probeFeed(address)
      : { ok: false as const, error: t.editor.feedRefused };
    setReading(false);
    if (!probe.ok) {
      showTab('main');
      setProblem(probe.error);
      return false;
    }
    if (!form.save({ url: probe.url }, probe.feed.title)) return false;
    flash(t.editor.feedRead(probe.feed.items.length));
    return true;
  }

  const hint = reading ? t.editor.feedReading : problem ? t.editor.feedProblem(problem) : t.editor.feedHint;
  return (
    <Shell
      {...form.shell}
      dirty={dirty}
      busy={reading}
      saveLabel={problem ? t.editor.saveAnyway : undefined}
      onSave={save}
      tabs={{
        main: (
          <>
            <label>
              {t.editor.fields.feed.url}
              <input
                value={url}
                placeholder={t.editor.fields.feed.placeholder}
                aria-invalid={form.invalid || undefined}
                autoComplete="off"
                autoFocus
                onChange={(e) => {
                  setUrl(e.target.value);
                  setProblem(null);
                  form.setInvalid(false);
                }}
              />
            </label>
            <p className="hint" role="status">
              {hint}
            </p>
            {form.commonFields}
          </>
        ),
        look: form.lookTab,
        shape: form.shapeTab,
      }}
    />
  );
}

// ---------- Intégration ----------

const MAX_CODE = typeOf('embed')!.fields.find(({ key }) => key === 'code')!.max!;

export function EmbedForm({ subject }: { subject: Subject }) {
  const form = useItemForm('embed', subject);
  // L'adresse d'origine si on en avait collé une, sinon le code.
  const [text, setText] = useState(fieldOf(form.item, 'url') || fieldOf(form.item, 'code'));
  const dirty = useDirty({ ...form.state, text });

  function save() {
    const embed = toEmbed(text);
    if (!embed) return form.fail(t.editor.embedEmpty);
    if (embed.code.length > MAX_CODE) return form.fail(t.editor.embedTooLong);
    const source = embed.url || embedSource(embed.code);
    return form.save(
      { code: embed.code, url: embed.url || null },
      source ? hostOf(source) : typeName('embed'),
    );
  }

  return (
    <Shell
      {...form.shell}
      dirty={dirty}
      onSave={save}
      tabs={{
        main: (
          <>
            <label>
              {t.editor.fields.embed.code}
              <textarea
                value={text}
                rows={6}
                placeholder={t.editor.fields.embed.placeholder}
                aria-invalid={form.invalid || undefined}
                spellCheck={false}
                autoFocus
                onChange={(e) => {
                  setText(e.target.value);
                  form.setInvalid(false);
                }}
              />
            </label>
            <p className="hint">{canRunScripts() ? t.editor.embedHint : t.editor.embedHintFirefox}</p>
            {form.commonFields}
          </>
        ),
        look: form.lookTab,
        shape: form.shapeTab,
      }}
    />
  );
}
