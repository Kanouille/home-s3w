// Images : lecture d'un fichier de l'ordinateur, et accès à celles que Home S3W garde (« asset:… »).

import { useEffect, useState } from 'react';
import { isAssetRef } from '../domain/assets';
import { loadAsset, saveAsset } from '../storage/asset-storage';
import { blobToWebp } from './page-assets';

/** Plus grand côté gardé : net en plein écran sur un écran courant. */
export const PHOTO_SIDE = 1600;
/** Image associée à un élément ou une porte. */
export const STYLE_SIDE = 512;
/** Au-delà, un ajout groupé est tronqué. */
export const MAX_BATCH = 200;

/** Réduit une image de l'ordinateur, la garde, et renvoie sa référence. */
export async function keepFile(file: File, maxSide: number): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('not-an-image');
  return saveAsset(await blobToWebp(file, maxSide));
}

const contents = new Map<string, Promise<string | null>>();

/** Adresse affichable d'une image : elle-même, ou le contenu gardé. null : image perdue. */
export function imageSource(image: string): Promise<string | null> {
  if (!isAssetRef(image)) return Promise.resolve(image);
  let content = contents.get(image);
  if (!content) {
    content = loadAsset(image).catch(() => null);
    contents.set(image, content);
    // Une image absente peut arriver plus tard (restauration, autre onglet) : l'échec n'est pas retenu.
    void content.then((found) => found ?? contents.delete(image));
  }
  return content;
}

export function useImageSource(image: string | undefined): string | null {
  const [source, setSource] = useState<string | null>(null);
  useEffect(() => {
    setSource(null);
    let alive = true;
    if (image) void imageSource(image).then((found) => alive && setSource(found));
    return () => {
      alive = false;
    };
  }, [image]);
  return source;
}

export const baseName = (name: string) => name.replace(/\.[^.]+$/, '').trim();

/** Images d'une sélection ou d'un dossier, dans l'ordre naturel des noms. */
export const imageFiles = (files: Iterable<File>): File[] =>
  [...files]
    .filter((file) => file.type.startsWith('image/'))
    .sort((a, b) =>
      (a.webkitRelativePath || a.name).localeCompare(b.webkitRelativePath || b.name, undefined, {
        numeric: true,
      }),
    );
