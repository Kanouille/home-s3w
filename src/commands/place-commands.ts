import { newPlace } from '../domain/document';
import {
  cleanAngle,
  cleanGrid,
  cleanLook,
  cleanPose,
  cleanShape,
  cleanSize,
  FRAME_SHAPES,
  NAVIGATIONS,
} from '../domain/geometry';
import { MAX_TITLE } from '../domain/item-types';
import { bodiesIn, placeFloor, placeReturnGate } from '../domain/layout';
import { attach } from '../domain/placements';
import { clip } from '../domain/text';
import { freeze, readCell, settle, shownLayout } from './arrange';
import { command, refuse } from './command';
import { cell, getPlace, size } from './lookup';
import { applyStyle } from './object-commands';
import { s } from './schema';

const readName = (name: string) => clip(name, MAX_TITLE) || refuse('name-missing');

export const placeCommands = {
  'place.create': command({
    summary: 'Crée un lieu, et la porte qui y mène depuis un lieu existant.',
    params: s.object({
      parentId: s.id('lieu où poser la porte'),
      name: s.string(),
      at: s.optional(cell),
      color: s.nullable(s.string('#rrggbb')),
      image: s.nullable(s.string()),
      size: s.optional(size),
      shape: s.optional(s.oneOf(...FRAME_SHAPES)),
    }),
    run(doc, { parentId, name, at, size, shape, ...style }) {
      getPlace(doc, parentId);
      const place = newPlace(readName(name));
      applyStyle(place, style);
      const shown = at && shownLayout(doc, parentId);
      doc.places[place.id] = place;
      const gateSize = cleanSize(size);
      const gate = attach(doc, parentId, {
        target: { kind: 'place', id: place.id },
        kind: 'instance',
        ...(gateSize && { size: gateSize }),
        ...(shape && { shape }),
      });
      if (at && shown) settle(doc, parentId, new Map([[gate.id, { cell: readCell(at) }]]), shown);
      return { placeId: place.id, placementId: gate.id };
    },
  }),

  'place.rename': command({
    summary: 'Renomme un lieu.',
    params: s.object({ id: s.id(), name: s.string() }),
    run(doc, { id, name }) {
      getPlace(doc, id).name = readName(name);
    },
  }),

  'place.setLook': command({
    summary:
      'Remplace l’apparence d’un lieu : décor, couleur, teinte des éléments, mode. Un réglage absent est hérité.',
    params: s.object({
      id: s.id(),
      look: s.object({
        decor: s.optional(s.string('identifiant de décor, ou none pour un fond uni')),
        hue: s.optional(s.number('0 à 359')),
        color: s.optional(s.string('#rrggbb')),
        tint: s.optional(s.boolean()),
        mode: s.optional(s.oneOf('light', 'dark')),
      }),
    }),
    run(doc, { id, look }) {
      const place = getPlace(doc, id);
      const cleaned = cleanLook(look);
      for (const key of Object.keys(look) as (keyof typeof look)[]) {
        if (cleaned?.[key] === undefined) refuse('invalid-params', key);
      }
      if (cleaned) place.look = cleaned;
      else delete place.look;
    },
  }),

  'place.setGrid': command({
    summary: 'Règle les dimensions d’un lieu, en cases, et le contour de son sol.',
    // Les cases hors du nouveau sol sont gardées : elles resservent si le lieu est de nouveau agrandi.
    growsPlaces: false,
    params: s.object({
      id: s.id(),
      grid: s.object({
        width: s.optional(s.number('5 à 41')),
        depth: s.optional(s.number('5 à 60')),
        levels: s.optional(s.number('1 à 12')),
        shape: s.optional(s.string('rectangle, circle, diamond, triangle ou hexagon')),
      }),
    }),
    run(doc, { id, grid }) {
      const place = getPlace(doc, id);
      if (grid.shape && !cleanShape(grid.shape)) refuse('invalid-params', 'shape');
      place.grid = cleanGrid({ ...place.grid, ...grid }, place.grid);
    },
  }),

  'place.setReturn': command({
    summary:
      'Déplace ou oriente la porte de retour d’un lieu (à l’Accueil : la porte « Tags »). null : place ou orientation d’origine.',
    params: s.object({ id: s.id(), at: s.nullable(cell), angle: s.nullable(s.number('degrés')) }),
    run(doc, { id, at, angle }) {
      const place = getPlace(doc, id);
      if (at) {
        const shown = shownLayout(doc, id);
        const found = placeReturnGate(bodiesIn(doc, id), placeFloor(doc, place), readCell(at), shown);
        // Les autres sont figés où ils sont : seule la porte de retour bouge.
        freeze(doc, id, shown);
        place.returnCell = found ?? refuse('place-full');
      } else if (at === null) delete place.returnCell;
      if (typeof angle === 'number') place.returnAngle = cleanAngle(angle);
      else if (angle === null) delete place.returnAngle;
    },
  }),

  'place.setNavigation': command({
    summary: 'Choisit comment on se déplace dans un lieu : vue d’ensemble (overview) ou à pied (walk).',
    params: s.object({ id: s.id(), navigation: s.oneOf(...NAVIGATIONS) }),
    run(doc, { id, navigation }) {
      const place = getPlace(doc, id);
      if (navigation === 'walk') place.navigation = navigation;
      else delete place.navigation;
    },
  }),

  'place.setStart': command({
    summary:
      'Choisit la position de départ d’un lieu pour une façon de s’y déplacer. null : position d’origine.',
    params: s.object({
      id: s.id(),
      navigation: s.oneOf(...NAVIGATIONS),
      pose: s.nullable(
        s.object({
          eye: s.triple('position de l’œil, en unités de la scène'),
          look: s.triple('point regardé'),
        }),
      ),
    }),
    run(doc, { id, navigation, pose }) {
      const place = getPlace(doc, id);
      const starts = { ...place.starts };
      if (pose) starts[navigation] = cleanPose(pose) ?? refuse('invalid-params', 'pose');
      else delete starts[navigation];
      if (Object.keys(starts).length) place.starts = starts;
      else delete place.starts;
    },
  }),
};
