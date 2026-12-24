import { useEffect, useState, type ChangeEvent } from 'react';
import { keepFile, STYLE_SIDE, useImageSource } from '../../browser/images';
import { cleanImage, isAssetRef } from '../../domain/assets';
import { t } from '../../messages/fr';
import { flash, type Style } from '../../state/ui';
import { ColorField } from './controls';

type ImageState = 'none' | 'checking' | 'kept' | 'remote' | 'no3d' | 'broken';

const loads = (source: string, cors: boolean) =>
  new Promise<boolean>((resolve) => {
    const image = new Image();
    if (cors) image.crossOrigin = 'anonymous';
    image.onload = () => resolve(true);
    image.onerror = () => resolve(false);
    image.src = source;
  });

/** Une image web n'entre dans la scène 3D que si son site l'autorise (en-tête CORS). */
export function useImageState(image: string | undefined): ImageState {
  const [state, setState] = useState<ImageState>('none');
  useEffect(() => {
    if (!image) return setState('none');
    if (isAssetRef(image)) return setState('kept');
    let alive = true;
    setState('checking');
    void (async () => {
      const next = (await loads(image, true)) ? 'remote' : (await loads(image, false)) ? 'no3d' : 'broken';
      if (alive) setState(next);
    })();
    return () => {
      alive = false;
    };
  }, [image]);
  return state;
}

export const imageHint = (state: ImageState, none: string): string =>
  ({
    none,
    checking: t.editor.imageChecking,
    kept: t.editor.imageKept,
    remote: t.editor.imageRemote,
    no3d: t.editor.imageNo3d,
    broken: t.editor.imageBroken,
  })[state];

const webAddress = (image: string | undefined) => (image && !isAssetRef(image) ? image : '');

interface AppearanceProps {
  /** Où va l'image associée ; absent : pas d'image (une photo ou un écran a déjà la sienne). */
  image?: 'volume' | 'gate' | 'card' | 'block';
  value: Style;
  onChange: (style: Style) => void;
}

/** Couleur et image associée d'un objet, partagées par toutes ses présences. */
export function Appearance({ image: imageUse, value, onChange }: AppearanceProps) {
  const [web, setWeb] = useState(webAddress(value.image));
  const state = useImageState(value.image);
  const thumbnail = useImageSource(value.image);

  function setImage(image: string | undefined, address = '') {
    setWeb(address);
    onChange({ ...value, image });
  }

  async function pickFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setImage(await keepFile(file, STYLE_SIDE));
    } catch {
      flash(t.editor.photoUnreadable);
    }
  }

  return (
    <fieldset className="appearance">
      <legend>{t.editor.appearance}</legend>
      <ColorField
        label={t.editor.color}
        value={value.color}
        onChange={(color) => onChange({ ...value, color })}
      />
      {!value.color && <p className="hint">{t.editor.colorDefault}</p>}
      {imageUse && (
        <>
          <div className="ap-row ap-image">
            {thumbnail && state !== 'broken' && <img className="ap-thumb" src={thumbnail} alt="" />}
            <label className="ap-file">
              {value.image ? t.editor.replaceImage : t.editor.image[imageUse]}
              <input type="file" accept="image/*" onChange={pickFile} />
            </label>
            {value.image && (
              <button type="button" onClick={() => setImage(undefined)}>
                {t.editor.removeImage}
              </button>
            )}
          </div>
          <label>
            {t.editor.photoUrl}
            <input
              value={web}
              placeholder="https://…/image.png"
              autoComplete="off"
              onChange={(e) => setImage(cleanImage(e.target.value), e.target.value)}
            />
          </label>
          <p className="hint" role="status">
            {imageHint(state, t.editor.imageHint[imageUse])}
          </p>
        </>
      )}
    </fieldset>
  );
}
