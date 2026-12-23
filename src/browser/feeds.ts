// Flux RSS / Atom : lecture, cache et permission d'accès au site du flux.
// Les articles lus ne vont pas dans les données principales (ni annulation, ni export) : un cache
// à part, gardé dans le navigateur (clé seuil-feeds), relu à l'ouverture d'un onglet.

import { t } from '../messages/fr';
import { extension as api } from './platform';

export type FeedItem = { title: string; link: string; date?: number };
/**
 * at : date de la dernière lecture réussie ou tentée · error : raison du dernier échec (le dernier
 * contenu lu reste affiché) · title / site : titre et adresse du site, donnés par le flux.
 */
export type Feed = { at: number; title?: string; site?: string; items: FeedItem[]; error?: string };

const KEY = 'seuil-feeds';
/** Âge au-delà duquel un flux affiché est relu. */
export const FEED_MAX_AGE = 30 * 60 * 1000;
/** Articles gardés par flux (l'écran en montre 5, le panneau tous). */
export const FEED_ITEMS = 20;

const feeds = new Map<string, Feed>();
const pending = new Map<string, Promise<Feed>>();
const listeners = new Set<() => void>();
let loaded: Promise<void> | null = null;

/** Prévenu à chaque flux lu (pour redessiner écrans et panneaux). */
export function onFeedChange(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
const notify = () => listeners.forEach((f) => f());

function load(): Promise<void> {
  loaded ??= (async () => {
    try {
      const raw = api
        ? (await api.storage.local.get(KEY))[KEY]
        : JSON.parse(localStorage.getItem(KEY) ?? 'null');
      if (raw && typeof raw === 'object')
        for (const [k, v] of Object.entries(raw)) if (!feeds.has(k)) feeds.set(k, v as Feed);
    } catch {
      /* cache illisible : on relira */
    }
    notify();
  })();
  return loaded;
}

function save() {
  const obj = Object.fromEntries(feeds);
  if (api) {
    void api.storage.local.set({ [KEY]: obj });
    return;
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(obj));
  } catch {
    /* sans cache */
  }
}

/** Dernier contenu connu d'un flux (undefined : jamais lu). Déclenche le chargement du cache. */
export function feedOf(url: string): Feed | undefined {
  void load();
  return feeds.get(url);
}

/** Origine à autoriser pour lire le flux. */
const originOf = (url: string) => {
  try {
    return new URL(url).origin + '/*';
  } catch {
    return null;
  }
};

/**
 * Demande l'accès au site du flux. À appeler directement dans le geste de l'utilisateur (clic),
 * avant toute attente : le navigateur l'exige. Sans API de permission (aperçu hors extension) : true.
 */
export function askFeedPermission(url: string): Promise<boolean> {
  const origin = originOf(url);
  if (!origin) return Promise.resolve(false);
  const p = typeof chrome !== 'undefined' ? chrome.permissions : undefined;
  if (!p?.request) return Promise.resolve(true);
  return p.request({ origins: [origin] }).catch(() => false);
}

async function hasPermission(url: string): Promise<boolean> {
  const origin = originOf(url);
  const p = typeof chrome !== 'undefined' ? chrome.permissions : undefined;
  if (!origin) return false;
  if (!p?.contains) return true;
  return p.contains({ origins: [origin] }).catch(() => false);
}

/** Texte brut d'un titre (certains flux y mettent du HTML échappé). */
function plain(s: string | null | undefined): string {
  const t = (s ?? '').trim();
  if (!/[<&]/.test(t)) return t;
  return (new DOMParser().parseFromString(t, 'text/html').body.textContent ?? '').trim();
}

function httpUrl(u: string | null | undefined, base: string): string {
  try {
    const x = new URL((u ?? '').trim(), base);
    return x.protocol === 'http:' || x.protocol === 'https:' ? x.href : '';
  } catch {
    return '';
  }
}

const child = (el: Element, name: string) => Array.from(el.children).find((c) => c.localName === name);
/** Lien d'une entrée Atom : rel="alternate" ou sans rel. */
const atomLink = (el: Element) => {
  const links = Array.from(el.children).filter((c) => c.localName === 'link');
  const l = links.find((x) => (x.getAttribute('rel') ?? 'alternate') === 'alternate') ?? links[0];
  return l?.getAttribute('href') ?? l?.textContent ?? '';
};

/** Lit un document RSS 2.0, RSS 1.0 (RDF) ou Atom ; null si ce n'est pas un flux. */
export function parseFeed(xml: string, base: string): Omit<Feed, 'at'> | null {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) return null;
  const root = doc.documentElement;
  const atom = root.localName === 'feed';
  if (!atom && root.localName !== 'rss' && root.localName !== 'RDF') return null;
  const head = atom
    ? root
    : (Array.from(root.getElementsByTagName('*')).find((e) => e.localName === 'channel') ?? root);
  const entries = Array.from(root.getElementsByTagName('*')).filter(
    (e) => e.localName === (atom ? 'entry' : 'item'),
  );
  const items: FeedItem[] = entries.slice(0, FEED_ITEMS).map((e) => {
    const when = child(e, atom ? 'updated' : 'pubDate') ?? child(e, atom ? 'published' : 'date');
    const date = when ? Date.parse(when.textContent ?? '') : NaN;
    return {
      title: plain(child(e, 'title')?.textContent).slice(0, 300) || t.common.untitled,
      link: httpUrl(atom ? atomLink(e) : child(e, 'link')?.textContent, base),
      ...(Number.isFinite(date) ? { date } : {}),
    };
  });
  const site = httpUrl(atom ? atomLink(head) : child(head, 'link')?.textContent, base);
  return {
    title: plain(child(head, 'title')?.textContent).slice(0, 200) || undefined,
    site: site || undefined,
    items,
  };
}

/** Adresse d'un flux annoncé par une page HTML (<link rel="alternate" type="application/rss+xml">). */
function discover(html: string, base: string): string | null {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const l = doc.querySelector(
    'link[rel~="alternate"][type="application/rss+xml"], link[rel~="alternate"][type="application/atom+xml"]',
  );
  const u = l && httpUrl(l.getAttribute('href'), base);
  return u || null;
}

async function get(url: string): Promise<string> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(url, { credentials: 'omit', signal: ctl.signal, cache: 'no-cache' });
    if (!r.ok) throw new Error(t.network.status(r.status));
    return await r.text();
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw new Error(t.network.timeout);
    if (e instanceof TypeError) throw new Error(t.network.unreachable);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export type Probe = { ok: true; url: string; feed: Feed } | { ok: false; error: string };

/**
 * Lit l'adresse donnée : un flux, ou une page qui en annonce un (son adresse est alors renvoyée).
 * Sert à la fiche (vérifier avant d'enregistrer) ; le résultat entre dans le cache.
 */
export async function probeFeed(url: string): Promise<Probe> {
  try {
    const text = await get(url);
    let parsed = parseFeed(text, url);
    let at = url;
    if (!parsed) {
      const alt = discover(text, url);
      if (!alt) return { ok: false, error: t.network.noFeed };
      if (!(await hasPermission(alt))) return { ok: false, error: t.network.feedElsewhere(alt) };
      parsed = parseFeed(await get(alt), alt);
      if (!parsed) return { ok: false, error: t.network.feedUnreadable };
      at = alt;
    }
    const feed: Feed = { at: Date.now(), ...parsed };
    feeds.set(at, feed);
    save();
    notify();
    return { ok: true, url: at, feed };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Relit le flux s'il est plus vieux que FEED_MAX_AGE (ou toujours, avec force). Une seule lecture à la fois par flux. */
export async function refreshFeed(url: string, force = false): Promise<Feed | undefined> {
  await load();
  const cur = feeds.get(url);
  if (!force && cur && Date.now() - cur.at < FEED_MAX_AGE) return cur;
  const running = pending.get(url);
  if (running) return running;
  const job = (async (): Promise<Feed> => {
    try {
      if (!(await hasPermission(url))) throw new Error(t.network.feedForbidden);
      const parsed = parseFeed(await get(url), url);
      if (!parsed) throw new Error(t.network.feedGone);
      return { at: Date.now(), ...parsed };
    } catch (e) {
      return {
        at: Date.now(),
        items: cur?.items ?? [],
        title: cur?.title,
        site: cur?.site,
        error: (e as Error).message,
      };
    }
  })();
  pending.set(url, job);
  const feed = await job;
  pending.delete(url);
  feeds.set(url, feed);
  save();
  notify();
  return feed;
}
