// Intégrations web. Le code collé (scripts compris) n'est jamais exécuté dans la
// page d'accueil : il tourne dans embed.html, page isolée (« sandbox » du manifeste sous Chrome / Edge,
// plus l'attribut sandbox du cadre) qui n'a accès ni aux données ni aux API de l'extension.
// Firefox ne connaît pas les pages isolées d'extension : seuls les cadres <iframe> du code sont affichés.

import { normalizeUrl } from '../domain/urls';

/** Identifiant d'une vidéo YouTube dans une adresse (watch, youtu.be, shorts, embed). */
export function youtubeId(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^(www|m)\./, '');
    let id: string | null = null;
    if (host === 'youtu.be') id = u.pathname.slice(1);
    else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      id = u.searchParams.get('v') ?? u.pathname.match(/^\/(?:shorts|embed|live)\/([^/?#]+)/)?.[1] ?? null;
    }
    return id && /^[\w-]{6,20}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

const ALLOW = 'autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/**
 * Ce que l'utilisateur a collé → code à enregistrer. Une adresse seule devient un cadre (une vidéo
 * YouTube, son lecteur) et est gardée comme adresse d'origine ; un code est gardé tel quel.
 */
export function toEmbed(input: string): { code: string; url: string } | null {
  const s = input.trim();
  if (!s) return null;
  if (!/[<>\s]/.test(s)) {
    const url = normalizeUrl(s);
    if (!url || !/^https?:/.test(url)) return null;
    const yt = youtubeId(url);
    const src = yt ? `https://www.youtube-nocookie.com/embed/${yt}` : url;
    return { code: `<iframe src="${esc(src)}" allow="${ALLOW}" allowfullscreen></iframe>`, url };
  }
  return { code: s, url: '' };
}

/** Adresse représentative d'un code : la première source de cadre ou de script en http(s). */
export function embedSource(code: string): string {
  const m = code.match(/<(?:iframe|script)[^>]*\ssrc\s*=\s*["']?(https?:\/\/[^"'\s>]+)/i);
  return m ? m[1] : '';
}

/** Les pages isolées d'extension sont-elles disponibles (Chrome / Edge, ou aperçu hors extension) ? */
export function canRunScripts(): boolean {
  const m = typeof chrome !== 'undefined' ? chrome.runtime?.getManifest?.() : undefined;
  return !m || 'sandbox' in m;
}

/** Repli Firefox : les cadres <iframe> du code, en http(s) seulement. */
export function iframesOf(code: string): { src: string; title: string }[] {
  const doc = new DOMParser().parseFromString(code, 'text/html');
  return Array.from(doc.querySelectorAll('iframe'))
    .map((f) => ({ src: f.getAttribute('src') ?? '', title: f.getAttribute('title') ?? '' }))
    .filter((f) => /^https?:\/\//i.test(f.src));
}
