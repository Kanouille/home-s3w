// Icônes et aperçus enregistrés pour les liens.
// - au rangement par le bouton du navigateur : capture de l'onglet visible et favicon de la page ;
// - à la demande, pour des liens déjà rangés : lecture de la page (sans cookies), icône déclarée et
//   image d'aperçu (og:image). Tout est réduit puis gardé dans les données (WebP), export compris.

import { t } from '../messages/fr';

/** Côté d'une icône enregistrée (pastille d'un lien : 76 px de canvas). */
export const ICON_SIDE = 64;
/** Plus grand côté d'un aperçu (capture ou og:image) : vignette au survol, fiche du lien. */
export const PREVIEW_SIDE = 512;
const QUALITY = 0.8;
/** Délai par site (page, puis chaque image). */
const TIMEOUT = 8000;

/** Réduit une image (fichier lu, téléchargé ou capturé) et la renvoie en data:<type>. */
async function shrink(blob: Blob, maxSide: number, type: string): Promise<string> {
  let src: CanvasImageSource & { width: number; height: number };
  let done = () => {};
  try {
    const bmp = await createImageBitmap(blob);
    src = bmp;
    done = () => bmp.close();
  } catch {
    // SVG (et formats que createImageBitmap refuse) : passage par une balise <img>.
    const u = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = u;
      await img.decode();
      const w = img.naturalWidth || maxSide,
        h = img.naturalHeight || maxSide;
      src = Object.assign(img, { width: w, height: h });
    } finally {
      URL.revokeObjectURL(u);
    }
  }
  if (src.width < 2 || src.height < 2) {
    done();
    throw new Error(t.network.notImage);
  }
  const k = Math.min(1, maxSide / Math.max(src.width, src.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(src.width * k));
  c.height = Math.max(1, Math.round(src.height * k));
  const g = c.getContext('2d')!;
  if (type === 'image/jpeg') {
    g.fillStyle = '#ffffff'; // le JPEG n'a pas de transparence
    g.fillRect(0, 0, c.width, c.height);
  }
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, c.width, c.height);
  done();
  return c.toDataURL(type, QUALITY);
}
export const blobToWebp = (blob: Blob, maxSide: number) => shrink(blob, maxSide, 'image/webp');
export const blobToJpeg = (blob: Blob, maxSide: number) => shrink(blob, maxSide, 'image/jpeg');

async function get(url: string, signal?: AbortSignal): Promise<Response> {
  const ctl = new AbortController();
  const stop = () => ctl.abort();
  signal?.addEventListener('abort', stop);
  const timer = setTimeout(stop, TIMEOUT);
  try {
    const r = await fetch(url, { credentials: 'omit', signal: ctl.signal, redirect: 'follow' });
    if (!r.ok) throw new Error(t.network.status(r.status));
    return r;
  } catch (e) {
    if (signal?.aborted) throw new Error(t.network.cancelled);
    if ((e as Error).name === 'AbortError') throw new Error(t.network.timeout);
    if (e instanceof TypeError) throw new Error(t.network.unreachable);
    throw e;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}

/** Télécharge une image (http(s) ou data:) et la réduit. */
export async function urlToWebp(url: string, maxSide: number, signal?: AbortSignal): Promise<string> {
  const r = await get(url, signal);
  const blob = await r.blob();
  if (blob.type && !blob.type.startsWith('image/') && blob.type !== 'application/octet-stream')
    throw new Error(t.network.notImage);
  return blobToWebp(blob, maxSide);
}

const ALL_SITES = ['https://*/*', 'http://*/*'];
const perms = () => (typeof chrome !== 'undefined' ? chrome.permissions : undefined);

/**
 * Demande l'accès aux sites (facultatif). À appeler directement dans le geste
 * de l'utilisateur, avant toute attente. Les pages et leurs images (souvent sur un autre domaine) ne se
 * lisent qu'avec cet accès. Hors extension (aperçu de développement) : true.
 */
export function askSitesPermission(): Promise<boolean> {
  const p = perms();
  if (!p?.request) return Promise.resolve(true);
  return p.request({ origins: ALL_SITES }).catch(() => false);
}

const httpUrl = (u: string | null | undefined, base: string) => {
  if (!u?.trim()) return '';
  try {
    const x = new URL((u ?? '').trim(), base);
    return x.protocol === 'http:' || x.protocol === 'https:' ? x.href : '';
  } catch {
    return '';
  }
};

/** Plus grand côté annoncé par sizes="32x32 64x64" ; any (SVG) compte pour beaucoup. */
function declaredSize(sizes: string | null): number {
  if (!sizes) return 0;
  if (/any/i.test(sizes)) return 1000;
  return Math.max(0, ...sizes.split(/\s+/).map((s) => parseInt(s, 10) || 0));
}

/** Icône et aperçu annoncés par une page (adresses absolues). */
export function pageAssets(html: string, base: string): { icons: string[]; preview: string[] } {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  // <base href> éventuel
  const b = httpUrl(doc.querySelector('base[href]')?.getAttribute('href'), base) || base;
  const icons = Array.from(doc.querySelectorAll<HTMLLinkElement>('link[rel][href]'))
    .filter((l) =>
      /(^|\s)(icon|apple-touch-icon|apple-touch-icon-precomposed)(\s|$)/i.test(l.getAttribute('rel') ?? ''),
    )
    .map((l) => ({
      href: httpUrl(l.getAttribute('href'), b),
      // apple-touch-icon : 180 px sans attribut sizes.
      size: declaredSize(l.getAttribute('sizes')) || (/apple/i.test(l.getAttribute('rel') ?? '') ? 180 : 16),
    }))
    .filter((x) => x.href)
    .sort((x, y) => y.size - x.size)
    .map((x) => x.href);
  icons.push(httpUrl('/favicon.ico', b));
  const meta = (sel: string) => httpUrl(doc.querySelector(sel)?.getAttribute('content'), b);
  const preview = [
    meta('meta[property="og:image:secure_url"]'),
    meta('meta[property="og:image"]'),
    meta('meta[name="og:image"]'),
    meta('meta[name="twitter:image"]'),
    meta('meta[property="twitter:image"]'),
    meta('meta[name="twitter:image:src"]'),
  ].filter(Boolean);
  return { icons: [...new Set(icons)].filter(Boolean), preview: [...new Set(preview)] };
}

export type Assets = { icon?: string; preview?: string };

/** Lit la page d'un lien et récupère son icône et son aperçu ; erreur si rien n'a pu être lu. */
export async function fetchAssets(
  pageUrl: string,
  signal?: AbortSignal,
): Promise<Assets & { missing: string[] }> {
  const r = await get(pageUrl, signal);
  const type = r.headers.get('content-type') ?? '';
  const html = /html|xml/i.test(type) || !type ? (await r.text()).slice(0, 2_000_000) : '';
  const found = pageAssets(html, r.url || pageUrl);
  const out: Assets & { missing: string[] } = { missing: [] };
  for (const u of found.icons) {
    try {
      out.icon = await urlToWebp(u, ICON_SIDE, signal);
      break;
    } catch (e) {
      if (signal?.aborted) throw e;
    }
  }
  for (const u of found.preview) {
    try {
      out.preview = await urlToWebp(u, PREVIEW_SIDE, signal);
      break;
    } catch (e) {
      if (signal?.aborted) throw e;
    }
  }
  if (!out.icon) out.missing.push(t.network.noIcon);
  if (!out.preview)
    out.missing.push(found.preview.length ? t.network.previewUnreadable : t.network.noPreview);
  return out;
}

export type BatchItem = { id: string; url: string; title: string };
export type BatchResult = BatchItem & Assets & { error?: string };

/** Traite les liens 4 par 4 ; onDone est appelé après chaque lien. Annulable par signal. */
export async function runBatch(
  items: BatchItem[],
  onDone: (r: BatchResult) => void,
  signal: AbortSignal,
  concurrency = 4,
): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length && !signal.aborted) {
      const it = items[next++];
      try {
        const a = await fetchAssets(it.url, signal);
        if (signal.aborted) return;
        onDone({
          ...it,
          icon: a.icon,
          preview: a.preview,
          ...(a.icon || a.preview ? {} : { error: a.missing.join(', ') }),
        });
      } catch (e) {
        if (signal.aborted) return;
        onDone({ ...it, error: (e as Error).message });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
}
