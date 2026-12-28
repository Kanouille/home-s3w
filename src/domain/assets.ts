// Images gardées par Home S3W. Le document n'en contient que la référence (« asset:<empreinte> ») :
// il reste léger à copier, à annuler et à enregistrer. Le contenu vit dans storage/asset-storage.ts.

import type { Id, HomeDocument } from './document';
import { typeOf } from './item-types';
import { normalizeUrl } from './urls';

export const ASSET_PREFIX = 'asset:';
export const MAX_ASSET_LENGTH = 8_000_000;

const DATA_IMAGE = /^data:image\/(jpeg|png|webp|gif);base64,[a-z0-9+/=]+$/i;
const ASSET_REF = /^asset:[a-z0-9-]{8,64}$/;

export const isAssetRef = (value: unknown): value is string =>
  typeof value === 'string' && ASSET_REF.test(value);
export const isDataImage = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= MAX_ASSET_LENGTH && DATA_IMAGE.test(value);

/** Référence d'image valide : « asset:… » ou adresse http(s). */
export function cleanImage(value: unknown): string | undefined {
  if (isAssetRef(value)) return value;
  if (typeof value !== 'string' || !/^\s*https?:\/\//i.test(value)) return undefined;
  return normalizeUrl(value) ?? undefined;
}

/** Empreinte non cryptographique (deux fois cyrb53) : deux images identiques ne sont gardées qu'une fois. */
export function assetRef(content: string): string {
  return `${ASSET_PREFIX}${cyrb53(content, 1)}-${cyrb53(content, 2)}-${content.length.toString(36)}`;
}

function cyrb53(text: string, seed: number): string {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36).padStart(11, '0');
}

/** Toutes les images enregistrées dont le document a besoin. */
export function usedAssets(doc: HomeDocument): Set<Id> {
  const refs = new Set<Id>();
  const add = (value: unknown) => {
    if (isAssetRef(value)) refs.add(value);
  };
  for (const place of Object.values(doc.places)) add(place.image);
  for (const item of Object.values(doc.items)) {
    add(item.image);
    const known = typeOf(item.type);
    for (const [key, value] of Object.entries(item.fields)) {
      // Type inconnu : dans le doute, tout ce qui ressemble à une référence est gardé.
      if (!known || known.fields.some((field) => field.key === key && field.kind === 'image')) add(value);
    }
  }
  return refs;
}
