// Textures dessinées sur canvas : icônes des liens et étiquettes de texte.
// Partagées entre la scène principale et les scènes vues à travers les portes.

import { CanvasTexture, Color, SRGBColorSpace, Texture } from 'three';
import { faviconUrl } from '../browser/platform';
import { imageSource } from '../browser/images';
import { t as text } from '../messages/fr';
import type { Block } from '../domain/markdown';
import { drawBlocks } from './screen-markdown';

const listeners = new Set<() => void>();
/** Prévenu quand une favicon finit de charger (rendu à la demande : il faut redessiner). */
export function onTextureChange(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function texture(canvas: HTMLCanvasElement): CanvasTexture {
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const redraw = () => listeners.forEach((listener) => listener());

/** Charge une image pour la 3D. failed : introuvable, ou refusée par son site (sans autorisation CORS). */
export function loadImage(image: string, loaded: (img: HTMLImageElement) => void, failed = () => {}) {
  void imageSource(image).then((source) => {
    if (!source) return failed();
    const img = new Image();
    if (/^https?:/.test(source)) img.crossOrigin = 'anonymous';
    img.onload = () => (img.naturalWidth > 1 && img.naturalHeight > 1 ? loaded(img) : failed());
    img.onerror = failed;
    img.src = source;
  });
}

const icons = new Map<string, CanvasTexture>();

/**
 * Pastille d'un élément : image choisie (recadrée, couvre tout), sinon icône enregistrée, sinon
 * favicon du navigateur, sinon initiale du titre.
 */
export function iconTexture(source: {
  url?: string;
  title: string;
  image?: string;
  icon?: string;
}): CanvasTexture {
  const { url, title, image, icon } = source;
  const initial = (title[0] ?? '?').toUpperCase();
  const id = `${initial}|${image ?? icon ?? url ?? ''}`;
  const cached = icons.get(id);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const disc = () => {
    g.clearRect(0, 0, 128, 128);
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(64, 64, 62, 0, Math.PI * 2);
    g.fill();
  };
  disc();
  g.fillStyle = '#64646c';
  g.font = '600 62px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(initial, 64, 68);
  const t = texture(c);
  icons.set(id, t);

  const src = image ?? icon ?? (url ? faviconUrl(url) : null);
  if (!src) return t;
  const draw = (img: HTMLImageElement) => {
    disc();
    g.imageSmoothingQuality = 'high';
    if (image) {
      const w = img.naturalWidth,
        h = img.naturalHeight,
        k = 124 / Math.min(w, h);
      g.save();
      g.beginPath();
      g.arc(64, 64, 62, 0, Math.PI * 2);
      g.clip();
      g.drawImage(img, 64 - (w * k) / 2, 64 - (h * k) / 2, w * k, h * k);
      g.restore();
    } else g.drawImage(img, 26, 26, 76, 76);
    t.needsUpdate = true;
    redraw();
  };
  loadImage(src, draw);
  return t;
}

const badges = new Map<string, CanvasTexture>();
/** Marque d'un raccourci : une flèche, barrée de rouge quand l'original n'existe plus. */
export function badgeTexture(broken: boolean): CanvasTexture {
  const cached = badges.get(String(broken));
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = broken ? '#e53935' : '#1d1d1f';
  g.strokeStyle = '#ffffff';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(32, 32, 29, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.lineWidth = 6;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  if (broken) {
    g.moveTo(22, 22);
    g.lineTo(42, 42);
    g.moveTo(42, 22);
    g.lineTo(22, 42);
  } else {
    g.moveTo(21, 43);
    g.lineTo(43, 21);
    g.moveTo(26, 21);
    g.lineTo(43, 21);
    g.lineTo(43, 38);
  }
  g.stroke();
  const t = texture(c);
  badges.set(String(broken), t);
  return t;
}

export type Label = { map: CanvasTexture; aspect: number };
const labels = new Map<string, Label>();
const PX_H = 64; // hauteur d'une ligne, en pixels de canvas

/** Étiquette en pastille : un titre, et une ligne secondaire facultative. */
export function labelTexture(text: string, sub: string, dark: boolean): Label {
  const key = `${dark ? 1 : 0}|${text}|${sub}`;
  const cached = labels.get(key);
  if (cached) return cached;

  const main = '600 40px system-ui, sans-serif';
  const small = '400 30px system-ui, sans-serif';
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  const fit = (s: string, font: string, max: number) => {
    g.font = font;
    if (g.measureText(s).width <= max) return s;
    while (s.length > 1 && g.measureText(s + '…').width > max) s = s.slice(0, -1);
    return s + '…';
  };
  const t1 = fit(text, main, 560);
  const t2 = sub ? fit(sub, small, 560) : '';
  g.font = main;
  let w = g.measureText(t1).width;
  if (t2) {
    g.font = small;
    w = Math.max(w, g.measureText(t2).width);
  }
  c.width = Math.ceil(w + 48);
  c.height = t2 ? PX_H * 2 - 8 : PX_H;

  g.fillStyle = dark ? 'rgba(28, 29, 37, .82)' : 'rgba(255, 255, 255, .88)';
  g.beginPath();
  g.roundRect(0, 0, c.width, c.height, 22);
  g.fill();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = dark ? '#ececef' : '#1d1d1f';
  g.font = main;
  g.fillText(t1, c.width / 2, PX_H / 2 + 2);
  if (t2) {
    g.fillStyle = dark ? '#9a9aa4' : '#64646c';
    g.font = small;
    g.fillText(t2, c.width / 2, PX_H + 18);
  }
  const label = { map: texture(c), aspect: c.width / c.height };
  labels.set(key, label);
  return label;
}

/** Couleurs d'un lieu. tint : orb et frame sont la couleur choisie du lieu, telle quelle (sphères plus opaques). */
export type Palette = {
  bg: string;
  floor: string;
  grid: string;
  orb: string;
  frame: string;
  accent: string;
  tint?: boolean;
};

// Teinte / saturation / luminosité exprimées en sRGB (comme en CSS), pas dans l'espace linéaire de three.js.
const hsl = (h: number, s: number, l: number) =>
  '#' + new Color().setHSL(h / 360, s, l, SRGBColorSpace).getHexString();

/**
 * Palette d'un lieu. Couleur choisie : la palette part de sa teinte et de sa
 * saturation réelles (un gris donne un lieu gris, une couleur vive un lieu plus saturé) ; le mode
 * règle toujours la clarté. tint : sphères et cadres prennent la couleur telle quelle.
 * Sinon : teinte seule (avant v0.21), saturation fixe ; hue null = neutre.
 */
export function palette(
  look: { hue: number | null; color?: string | null; tint?: boolean },
  dark: boolean,
): Palette {
  const { hue, color } = look;
  if (color) {
    const c = { h: 0, s: 0, l: 0 };
    new Color(color).getHSL(c, SRGBColorSpace);
    const h = c.h * 360,
      s = c.s;
    const orb = look.tint ? color : hsl(h, Math.min(1, s * 0.9), dark ? 0.62 : 0.55);
    const frame = look.tint ? color : hsl(h, s * 0.8, dark ? 0.55 : 0.5);
    return {
      bg: hsl(h, s * 0.55, dark ? 0.075 : 0.915),
      floor: hsl(h, s * 0.55, dark ? 0.1 : 0.875),
      grid: hsl(h, s * 0.7, dark ? 0.3 : 0.68),
      orb,
      frame,
      accent: dark ? '#8c9eff' : '#3d5afe',
      tint: !!look.tint,
    };
  }
  const h = hue ?? 230;
  const s = hue == null ? 0.16 : 0.4;
  return {
    bg: hsl(h, s, dark ? 0.075 : 0.915),
    floor: hsl(h, s, dark ? 0.1 : 0.875),
    grid: hsl(h, s + 0.1, dark ? 0.3 : 0.68),
    orb: hsl(h, 0.65, dark ? 0.62 : 0.55),
    frame: hsl(h, 0.55, dark ? 0.55 : 0.5),
    accent: dark ? '#8c9eff' : '#3d5afe',
  };
}

// ---------- Porte au repos ----------

let veil: CanvasTexture | null = null;
/**
 * Voile d'une porte au repos (opaque : l'arche est pleine derrière) : dégradé gris clair, plus lumineux
 * au centre et en bas, teinté par la couleur du matériau. La porte ne montre le lieu suivant qu'au survol.
 */
export function veilTexture(): CanvasTexture {
  if (veil) return veil;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d')!;
  const v = g.createLinearGradient(0, 0, 0, 256);
  v.addColorStop(0, '#c9cad0');
  v.addColorStop(1, '#eeeff2');
  g.fillStyle = v;
  g.fillRect(0, 0, 128, 256);
  const r = g.createRadialGradient(64, 160, 4, 64, 160, 110);
  r.addColorStop(0, 'rgba(255,255,255,0.95)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 256);
  return (veil = texture(c));
}

// ---------- Photos ----------

export type Photo = { map: Texture; aspect: number };
const photos = new Map<string, Photo>();

/** Cadre de remplacement : image en cours de chargement, ou que son site refuse en 3D. */
function placeholder(text: string): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 400;
  c.height = 300;
  const g = c.getContext('2d')!;
  g.fillStyle = '#d9dae0';
  g.fillRect(0, 0, 400, 300);
  g.fillStyle = '#6b6c75';
  g.font = '600 34px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 200, 150);
  return texture(c);
}

/**
 * Texture d'une photo, partagée entre toutes ses apparitions (scène et aperçus des portes).
 * L'objet renvoyé est complété au chargement (map, aspect) et onTextureChange prévient :
 * le composant qui l'affiche doit alors se redessiner.
 */
export function photoTexture(src: string): Photo {
  const cached = photos.get(src);
  if (cached) return cached;
  const photo: Photo = { map: placeholder('…'), aspect: 4 / 3 };
  loadImage(
    src,
    (img) => {
      const map = new Texture(img);
      map.colorSpace = SRGBColorSpace;
      map.anisotropy = 4;
      map.needsUpdate = true;
      photo.map = map;
      photo.aspect = img.naturalWidth / img.naturalHeight;
      redraw();
    },
    () => {
      photo.map = placeholder(text.scene.photo);
      redraw();
    },
  );
  photos.set(src, photo);
  return photo;
}

// ---------- Écrans des éléments riches ----------

/**
 * Contenu d'un écran : en-tête (sorte + titre), puis lignes (titres d'un flux), informations et notes, ou
 * image (vignette d'une vidéo) ; pied : état (date de lecture, erreur, « clic : ouvrir »).
 */
export type ScreenContent = {
  badge: string;
  title: string;
  lines?: string[];
  /** Informations d'une fiche, une par ligne. */
  facts?: string[];
  portrait?: HTMLImageElement | null;
  /** Notes, sous les informations. */
  blocks?: Block[];
  thumb?: HTMLImageElement | null;
  big?: string;
  footer?: string;
  dark: boolean;
};

const SW = 768,
  SH = 480; // SCREEN_ASPECT = 1,6

/** Texture d'un écran, dessinée à chaque changement de contenu ; à libérer par l'appelant (dispose). */
export function screenTexture(s: ScreenContent): Photo {
  const c = document.createElement('canvas');
  c.width = SW;
  c.height = SH;
  const g = c.getContext('2d')!;
  const fg = s.dark ? '#ececef' : '#1d1d1f';
  const muted = s.dark ? '#9a9aa4' : '#64646c';
  g.fillStyle = s.dark ? '#1c1d25' : '#fbfbfd';
  g.fillRect(0, 0, SW, SH);
  const fit = (t: string, max: number) => {
    if (g.measureText(t).width <= max) return t;
    while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1);
    return t + '…';
  };
  // En-tête
  g.font = '700 26px system-ui, sans-serif';
  const bw = g.measureText(s.badge).width + 28;
  g.fillStyle = s.dark ? '#8c9eff' : '#3d5afe';
  g.beginPath();
  g.roundRect(28, 26, bw, 40, 20);
  g.fill();
  g.fillStyle = '#ffffff';
  g.textBaseline = 'middle';
  g.fillText(s.badge, 42, 47);
  g.fillStyle = fg;
  g.font = '700 34px system-ui, sans-serif';
  g.fillText(fit(s.title, SW - bw - 80), 28 + bw + 18, 47);
  g.fillStyle = s.dark ? '#33343f' : '#e4e4ea';
  g.fillRect(28, 88, SW - 56, 2);

  const top = 112,
    bottom = s.footer ? SH - 62 : SH - 28;
  if (s.thumb) {
    // Vignette recadrée au centre dans la zone du contenu.
    const iw = s.thumb.naturalWidth,
      ih = s.thumb.naturalHeight,
      bw2 = SW - 56,
      bh = bottom - top;
    const k = Math.max(bw2 / iw, bh / ih);
    g.save();
    g.beginPath();
    g.roundRect(28, top, bw2, bh, 14);
    g.clip();
    g.drawImage(s.thumb, 28 + (bw2 - iw * k) / 2, top + (bh - ih * k) / 2, iw * k, ih * k);
    g.restore();
    g.fillStyle = 'rgba(0,0,0,.55)';
    g.beginPath();
    g.arc(SW / 2, (top + bottom) / 2, 46, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(SW / 2 - 14, (top + bottom) / 2 - 22);
    g.lineTo(SW / 2 + 24, (top + bottom) / 2);
    g.lineTo(SW / 2 - 14, (top + bottom) / 2 + 22);
    g.fill();
  } else if (s.lines) {
    g.font = '500 30px system-ui, sans-serif';
    s.lines.slice(0, 5).forEach((l, i) => {
      g.fillStyle = s.dark ? '#8c9eff' : '#3d5afe';
      g.beginPath();
      g.arc(40, top + 22 + i * 54, 6, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = fg;
      g.fillText(fit(l, SW - 100), 60, top + 22 + i * 54);
    });
  } else {
    const ink = {
      text: fg,
      muted,
      accent: s.dark ? '#8c9eff' : '#3d5afe',
      tint: s.dark ? '#2b2c37' : '#ececf2',
    };
    let y = top;
    let x = 28;
    if (s.portrait) {
      // Recadré au centre d'un carré.
      const { naturalWidth: w, naturalHeight: h } = s.portrait;
      const side = Math.min(w, h);
      const box = s.facts?.length || s.blocks?.length ? 200 : bottom - top;
      g.save();
      g.beginPath();
      g.roundRect(28, top, box, box, 18);
      g.clip();
      g.drawImage(s.portrait, (w - side) / 2, (h - side) / 2, side, side, 28, top, box, box);
      g.restore();
      x += box + 26;
    }
    g.font = '500 31px system-ui, sans-serif';
    g.fillStyle = fg;
    for (const fact of (s.facts ?? []).slice(0, 6)) {
      g.fillText(fit(fact, SW - 28 - x), x, y + 22);
      y += 46;
    }
    if (s.portrait) y = Math.max(y, top + 214);
    else if (s.facts?.length) y += 10;
    if (s.blocks) drawBlocks(g, s.blocks, { left: 28, top: y, right: SW - 28, bottom: SH - 20 }, ink);
  }
  if (s.big) {
    g.fillStyle = muted;
    g.font = '600 38px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText(fit(s.big, SW - 80), SW / 2, (top + bottom) / 2);
    g.textAlign = 'start';
  }
  if (s.footer) {
    g.fillStyle = muted;
    g.font = '400 24px system-ui, sans-serif';
    g.fillText(fit(s.footer, SW - 56), 28, SH - 32);
  }
  return { map: texture(c), aspect: SW / SH };
}
