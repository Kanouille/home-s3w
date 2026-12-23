import { useRef, useState, type ChangeEvent } from 'react';
import { baseName, imageFiles, keepFile, MAX_BATCH, PHOTO_SIDE, useImageSource } from '../../browser/images';
import { cleanImage, isAssetRef } from '../../domain/assets';
import { t } from '../../messages/fr';
import { transact } from '../../state/actions';
import { createTags } from '../../state/tags';
import { flash } from '../../state/ui';
import { imageHint, useImageState } from './Appearance';
import { LocationSelect } from './controls';
import { useItemForm } from './ItemForms';
import type { Subject } from './presence';
import { Shell, useDirty } from './Shell';

interface Photo {
  title: string;
  source: string;
}
/** Plusieurs photos ajoutées d'un coup. */
interface Batch {
  photos: Photo[];
  /** Nom du dossier choisi. */
  folder?: string;
  skipped: number;
  cut: number;
}

const SHOWN = 24;

function Thumbnail({ source, title }: Photo) {
  const src = useImageSource(source);
  return <li title={title}>{src && <img src={src} alt={title} />}</li>;
}

/** Une photo : fichier de l'ordinateur, réduit et gardé, ou adresse web. À la création, tout un lot est possible. */
export function PhotoForm({ subject }: { subject: Subject }) {
  const form = useItemForm('photo', subject);
  const { item, presence } = form;
  const original = String(item?.fields.source ?? '');
  const [source, setSource] = useState(original);
  const [web, setWeb] = useState(isAssetRef(original) ? '' : original);
  const [batch, setBatch] = useState<Batch | null>(null);
  const [ownPlace, setOwnPlace] = useState(true);
  const [progress, setProgress] = useState<[done: number, total: number] | null>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const dirty = useDirty({ ...form.state, source, batch: batch?.photos.length });
  const state = useImageState(source || undefined);
  const preview = useImageSource(source || undefined);

  async function pick(e: ChangeEvent<HTMLInputElement>, isFolder: boolean) {
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    if (!files.length) return;
    const images = imageFiles(files);
    const chosen = images.slice(0, MAX_BATCH);
    const photos: Photo[] = [];
    for (const [i, file] of chosen.entries()) {
      setProgress([i, chosen.length]);
      try {
        photos.push({ title: baseName(file.name), source: await keepFile(file, PHOTO_SIDE) });
      } catch {
        // Comptée avec les fichiers ignorés.
      }
    }
    setProgress(null);
    if (!photos.length) return flash(images.length ? t.editor.photoUnreadable : t.editor.photoNone);
    form.setInvalid(false);
    setWeb('');
    if (photos.length === 1 && !isFolder) {
      setBatch(null);
      setSource(photos[0].source);
      if (!form.title.trim()) form.setTitle(photos[0].title);
      return;
    }
    setSource('');
    setBatch({
      photos,
      folder: isFolder ? chosen[0].webkitRelativePath.split('/')[0] : undefined,
      skipped: files.length - images.length + chosen.length - photos.length,
      cut: images.length - chosen.length,
    });
  }

  function saveBatch({ photos, folder }: Batch): boolean {
    const { location: placeId, cell: at } = presence;
    const done = transact((execute) => {
      const tags = createTags(execute, presence.tags);
      const items = photos.map(({ title, source: image }) => ({
        type: 'photo',
        title,
        fields: { source: image },
        tags,
      }));
      if (!folder || !ownPlace) return execute('item.create', { placeId, at, items });
      const place = execute('place.create', { parentId: placeId, name: folder, at });
      return execute('item.create', { placeId: place.placeId, items });
    });
    if (done) flash(t.done.photosAdded(photos.length) + t.common.undoHint, 4000);
    return !!done;
  }

  function save(): boolean {
    if (batch) return saveBatch(batch);
    return source ? form.save({ source }, t.scene.photo) : form.fail(t.editor.photoMissing);
  }

  const hint = progress
    ? t.editor.photoReading(...progress)
    : batch
      ? t.editor.photoBatch(batch.photos.length, batch.skipped, batch.cut)
      : imageHint(state, t.editor.photoHint);
  const main = (
    <>
      {batch && (
        <ul className="photo-batch">
          {batch.photos.slice(0, SHOWN).map((photo, i) => (
            <Thumbnail key={i} {...photo} />
          ))}
          {batch.photos.length > SHOWN && <li className="more">+{batch.photos.length - SHOWN}</li>}
        </ul>
      )}
      {!batch && preview && state !== 'broken' && <img className="photo-preview" src={preview} alt="" />}
      <label>
        {item ? t.editor.photoFile : t.editor.photoFiles}
        <input
          type="file"
          accept="image/*"
          multiple={!item}
          disabled={!!progress}
          onChange={(e) => pick(e, false)}
        />
      </label>
      {!item && (
        <div className="photo-folder">
          <button type="button" disabled={!!progress} onClick={() => folderInput.current?.click()}>
            {t.editor.photoFolder}
          </button>
          <span className="muted">{t.editor.photoFolderHint}</span>
          <input
            ref={folderInput}
            type="file"
            hidden
            {...{ webkitdirectory: '' }}
            onChange={(e) => pick(e, true)}
          />
        </div>
      )}
      {!batch && (
        <label>
          {t.editor.photoUrl}
          <input
            value={web}
            placeholder="https://…/image.jpg"
            aria-invalid={form.invalid || undefined}
            autoComplete="off"
            onChange={(e) => {
              setWeb(e.target.value);
              setSource(cleanImage(e.target.value) ?? '');
              form.setInvalid(false);
            }}
          />
        </label>
      )}
      <p className="hint" role="status">
        {hint}
      </p>
      {batch ? (
        <>
          {presence.tagField}
          <LocationSelect value={presence.location} onChange={presence.setLocation} />
        </>
      ) : (
        form.commonFields
      )}
      {batch?.folder && (
        <label className="check">
          <input type="checkbox" checked={ownPlace} onChange={(e) => setOwnPlace(e.target.checked)} />
          {t.editor.photoOwnPlace(batch.folder)}
        </label>
      )}
    </>
  );

  return (
    <Shell
      {...form.shell}
      dirty={dirty}
      busy={!!progress}
      onSave={save}
      tabs={batch ? { main } : { main, look: form.lookTab, shape: form.shapeTab }}
    />
  );
}
