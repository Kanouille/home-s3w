// Conversion des données de Seuil 0.x : un arbre de groupes et de liens désignés par leur position,
// images comprises dans le document. Rien n'est perdu : positions, tailles, formes et apparences suivent.

import { assetRef, cleanImage, isDataImage } from './assets';
import {
  newId,
  newPlace,
  type FieldValue,
  type Grid,
  type Id,
  type Look,
  type Mode,
  type SeuilDocument,
  type TargetRef,
} from './document';
import { cleanAngle, cleanCell, cleanGrid, cleanShape, cleanSize } from './geometry';
import { attach } from './placements';
import { compact, sanitize } from './sanitize';

type Raw = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export interface Converted {
  document: SeuilDocument;
  /** Images sorties du document, par référence. */
  assets: Record<string, string>;
}

/** Dimensions d'un lieu qui n'en enregistrait pas. */
const IMPLICIT_GRID: Grid = { width: 15, depth: 19, levels: 5 };
const MAX_DEPTH = 64;

const SHAPES: Record<string, string> = {
  cylindre: 'cylinder',
  pyramide: 'pyramid',
  losange: 'diamond',
  tore: 'torus',
  cristal: 'crystal',
  arche: 'arch',
  cercle: 'circle',
  hexagone: 'hexagon',
};
const DECORS: Record<string, string> = {
  aucun: 'none',
  'atelier-cosy': 'cosy-workshop',
  'jardin-zen': 'zen-garden',
  'studio-lumineux': 'bright-studio',
  observatoire: 'observatory',
  'plage-crepuscule': 'dusk-beach',
  'bureau-de-nuit': 'night-office',
  'foret-brumeuse': 'misty-forest',
  'refuge-de-montagne': 'mountain-lodge',
  'station-orbitale': 'orbital-station',
  'fonds-sous-marins': 'seabed',
  'ville-low-poly': 'city-rooftop',
  'papier-origami': 'origami-paper',
};
const TYPES: Record<string, string> = { rss: 'feed', embed: 'embed', note: 'note' };

const translate = (names: Record<string, string>, value: unknown) =>
  typeof value === 'string' ? (names[value] ?? value) : undefined;

export const isLegacy = (source: unknown): boolean =>
  !!source && typeof source === 'object' && Array.isArray((source as Raw).groups);

export function convertLegacy(source: unknown): Converted {
  if (!isLegacy(source)) throw new Error('unknown-format');
  const root = source as Raw;
  const assets: Record<string, string> = {};

  /** Référence d'une image, mise de côté si elle était dans le document. */
  const image = (value: unknown): string | undefined => {
    if (!isDataImage(value)) return cleanImage(value);
    const ref = assetRef(value);
    assets[ref] = value;
    return ref;
  };
  const grid = (value: Raw | undefined): Grid =>
    value
      ? cleanGrid(
          { width: value.w, depth: value.d, levels: value.levels, shape: translate(SHAPES, value.shape) },
          IMPLICIT_GRID,
        )
      : { ...IMPLICIT_GRID };
  const MODES: Record<string, Mode> = { clair: 'light', sombre: 'dark' };
  const look = (value: Raw | undefined): Look | undefined =>
    value && compact({ ...value, decor: translate(DECORS, value.decor), mode: MODES[value.mode] });

  const home = newPlace('Accueil');
  home.grid = grid(root.grid);
  home.look = look(root.look);
  const doc: SeuilDocument = {
    format: 'seuil',
    version: 1,
    homeId: home.id,
    items: {},
    places: { [home.id]: home },
    placements: {},
    terms: {},
  };

  const put = (placeId: Id, target: TargetRef, raw: Raw) =>
    attach(
      doc,
      placeId,
      compact({
        target,
        kind: 'instance' as const,
        cell: cleanCell(raw.pos),
        size: cleanSize(raw.size),
        shape: cleanShape(translate(SHAPES, raw.shape)),
        angle: cleanAngle(raw.rot) || undefined,
      }),
    );

  const addLink = (placeId: Id, raw: Raw) => {
    const type = TYPES[raw.kind] ?? (raw.photo ? 'photo' : 'link');
    const fields: Record<string, FieldValue | undefined> =
      type === 'photo'
        ? { source: image(raw.photo) }
        : type === 'note'
          ? { body: String(raw.text ?? '') }
          : type === 'embed'
            ? { code: String(raw.text ?? ''), url: raw.url || undefined }
            : type === 'feed'
              ? { url: raw.url }
              : {
                  url: raw.url,
                  visits: raw.visits,
                  icon: image(raw.icon),
                  preview: image(raw.preview),
                  fetchedAt: raw.fetched,
                };
    const id = newId();
    doc.items[id] = {
      id,
      type,
      title: String(raw.title ?? ''),
      fields: compact(fields) as Record<string, FieldValue>,
      color: raw.color,
      image: image(raw.image),
      tags: [],
    };
    put(placeId, { kind: 'item', id }, raw);
  };

  const addFolder = (parentId: Id, raw: Raw, depth: number) => {
    if (!raw || typeof raw !== 'object' || depth > MAX_DEPTH) return;
    const place = newPlace(String(raw.name ?? ''));
    Object.assign(place, {
      grid: grid(raw.grid),
      look: look(raw.look),
      color: raw.color,
      image: image(raw.image),
      returnCell: raw.ret,
      returnAngle: raw.retRot,
    });
    doc.places[place.id] = place;
    put(parentId, { kind: 'place', id: place.id }, raw);
    for (const folder of list(raw.subgroups)) addFolder(place.id, folder, depth + 1);
    for (const link of list(raw.links)) addLink(place.id, link);
  };

  for (const folder of list(root.groups)) addFolder(home.id, folder, 1);
  // La relecture ordinaire vérifie le reste : adresses, couleurs, bornes.
  return { document: sanitize(doc), assets };
}

const list = (value: unknown): Raw[] =>
  Array.isArray(value) ? value.filter((x) => x && typeof x === 'object') : [];
