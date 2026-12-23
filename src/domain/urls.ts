const WEB_PROTOCOLS = ['http:', 'https:', 'file:'];

/** Adresse complète, ou null si elle n'est pas ouvrable (javascript:, chrome:…). */
export function normalizeUrl(raw: unknown): string | null {
  let text = String(raw ?? '').trim();
  if (!text) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = 'https://' + text;
  try {
    const url = new URL(text);
    return WEB_PROTOCOLS.includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

/** « exemple.fr », « https://… » : ce qu'on tape pour aller quelque part, plutôt que pour chercher. */
export const looksLikeUrl = (text: string) =>
  /^[a-z][a-z0-9+.-]*:\/\//i.test(text) || /^[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(text);

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
