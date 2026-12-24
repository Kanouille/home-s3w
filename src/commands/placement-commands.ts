// Actions communes à tous les objets, quel que soit leur type : elles portent sur leurs présences.

import type { Id, Placement, SeuilDocument } from '../domain/document';
import type { Spot } from '../domain/blocks';
import {
  cleanAngle,
  cleanBlockSize,
  cleanMount,
  cleanShape,
  cleanSize,
  FRAME_SHAPES,
  ITEM_SHAPES,
} from '../domain/geometry';
import { shapesOf, typeOf } from '../domain/item-types';
import { attach, detach, isBlock, isBroken, moveTo, wouldLoop } from '../domain/placements';
import { around, readCellFor, settle, shownLayout, spotsOf } from './arrange';
import { command, refuse } from './command';
import { cell, getPlace, getPlacements, mount as mountSchema, placementIds, size } from './lookup';
import { s } from './schema';

/** Refuse ce que le lieu ne peut pas recevoir. */
function checkAccepts(
  doc: SeuilDocument,
  placeId: Id,
  placements: readonly Placement[],
  kind?: Placement['kind'],
) {
  getPlace(doc, placeId);
  for (const { target, kind: ownKind } of placements) {
    if (target.kind === 'place' && (kind ?? ownKind) === 'instance' && wouldLoop(doc, target.id, placeId))
      refuse('place-inside-itself', target.id);
  }
}

/** Disposition commune d'origine, si toutes les présences viennent du même lieu. */
function commonSpots(doc: SeuilDocument, placements: readonly Placement[]): Map<Id, Spot> | null {
  const placeId = placements[0]?.placeId;
  return placements.every((p) => p.placeId === placeId)
    ? spotsOf(placements, shownLayout(doc, placeId))
    : null;
}

function byPlace(placements: readonly Placement[]): Map<Id, Placement[]> {
  const groups = new Map<Id, Placement[]>();
  for (const placement of placements)
    groups.set(placement.placeId, [...(groups.get(placement.placeId) ?? []), placement]);
  return groups;
}

/** Applique un changement d'encombrement ; chacun garde sa case si elle suffit, sinon la plus proche. */
function refit(doc: SeuilDocument, placements: readonly Placement[], change: (placement: Placement) => void) {
  for (const [placeId, group] of byPlace(placements)) {
    const shown = shownLayout(doc, placeId);
    const spots = spotsOf(group, shown);
    group.forEach(change);
    settle(doc, placeId, spots, shown);
  }
}

/** Nouvelles présences des mêmes objets dans un autre lieu, mêmes taille, forme et orientation. */
function addPresences(
  doc: SeuilDocument,
  ids: Id[],
  placeId: Id,
  kind: Placement['kind'],
  at?: [number, number, number],
) {
  const sources = getPlacements(doc, ids);
  for (const source of sources) if (isBroken(doc, source)) refuse('not-found', source.target.id);
  checkAccepts(doc, placeId, sources, kind);
  const origin = commonSpots(doc, sources);
  const shown = shownLayout(doc, placeId);
  const created = sources.map((source) => {
    const { target, size, shape, angle } = source;
    const copy: Omit<Placement, 'id' | 'placeId'> = { target: { ...target }, kind };
    if (size) copy.size = [...size];
    if (shape) copy.shape = shape;
    if (angle) copy.angle = angle;
    if (source.cell && isBlock(doc, source)) copy.cell = [...source.cell];
    return attach(doc, placeId, copy);
  });
  if (at) {
    const moved = origin && new Map(created.map(({ id }, i) => [id, origin.get(sources[i].id)!]));
    const spot = { cell: readCellFor(isBlock(doc, created[0]), at) };
    settle(doc, placeId, around(doc, spot, created, moved), shown);
  }
  return { placementIds: created.map(({ id }) => id) };
}

export const placementCommands = {
  'placement.move': command({
    summary: 'Déplace des présences vers une case ou un autre lieu, en gardant leur disposition.',
    params: s.object({
      ids: placementIds,
      placeId: s.optional(s.id('lieu de destination')),
      at: s.optional(cell),
      mount: s.optional(mountSchema),
    }),
    run(doc, { ids, placeId, at, mount }) {
      const placements = getPlacements(doc, ids);
      const destination = placeId ?? placements[0].placeId;
      const incoming = placements.filter((p) => p.placeId !== destination);
      checkAccepts(doc, destination, incoming);
      const origin = commonSpots(doc, placements);
      const shown = shownLayout(doc, destination);
      for (const { id } of incoming) moveTo(doc, id, destination);
      if (at) {
        const [first] = placements;
        const block = isBlock(doc, first);
        // Une porte se pose sur un cube, mais ne s'y accroche pas.
        if (mount && (block || first.target.kind === 'place')) refuse('invalid-params', 'mount');
        const spot = {
          cell: readCellFor(block, at),
          mount: mount && (cleanMount(mount) ?? refuse('invalid-params', 'mount')),
        };
        settle(doc, destination, around(doc, spot, placements, origin), shown);
      }
      return { placeId: destination };
    },
  }),

  'placement.alias': command({
    summary: 'Rend des objets présents dans un autre lieu aussi : le même objet, à plusieurs endroits.',
    params: s.object({ ids: placementIds, placeId: s.id('lieu de destination'), at: s.optional(cell) }),
    run: (doc, { ids, placeId, at }) => addPresences(doc, ids, placeId, 'instance', at),
  }),

  'placement.shortcut': command({
    summary: 'Pose des raccourcis : de simples renvois, qui ne gardent pas l’objet en vie.',
    params: s.object({ ids: placementIds, placeId: s.id('lieu de destination'), at: s.optional(cell) }),
    run: (doc, { ids, placeId, at }) => addPresences(doc, ids, placeId, 'shortcut', at),
  }),

  'placement.remove': command({
    summary:
      'Retire des présences. Un objet qui perd sa dernière instance est supprimé, un lieu avec son contenu.',
    params: s.object({ ids: placementIds }),
    run: (doc, { ids }) =>
      detach(
        doc,
        getPlacements(doc, ids).map(({ id }) => id),
      ),
  }),

  'placement.resize': command({
    summary: 'Change la taille de présences.',
    params: s.object({ ids: placementIds, size }),
    run(doc, params) {
      refit(doc, getPlacements(doc, params.ids), (placement) => {
        const cleaned = (isBlock(doc, placement) ? cleanBlockSize : cleanSize)(params.size);
        if (cleaned) placement.size = [...cleaned];
        else delete placement.size;
      });
    },
  }),

  'placement.reshape': command({
    summary:
      'Change la forme de présences : volume d’un élément, contour d’une porte ou d’une image. null : forme d’origine.',
    params: s.object({
      ids: placementIds,
      shape: s.nullable(s.oneOf(...new Set([...ITEM_SHAPES, ...FRAME_SHAPES]))),
    }),
    run(doc, params) {
      const shape = cleanShape(params.shape);
      for (const placement of getPlacements(doc, params.ids)) {
        const { target } = placement;
        const type = target.kind === 'item' ? typeOf(doc.items[target.id]?.type ?? '') : undefined;
        const allowed = target.kind === 'place' ? FRAME_SHAPES : shapesOf(type);
        if (shape && !(allowed as readonly string[]).includes(shape)) refuse('invalid-params', 'shape');
        if (shape) placement.shape = shape;
        else delete placement.shape;
      }
    },
  }),

  'placement.rotate': command({
    summary: 'Oriente des portes, en degrés.',
    params: s.object({ ids: placementIds, angle: s.number('degrés') }),
    run(doc, { ids, angle }) {
      const placements = getPlacements(doc, ids);
      for (const { id, target } of placements) if (target.kind !== 'place') refuse('gates-only', id);
      const cleaned = cleanAngle(angle);
      refit(doc, placements, (placement) => {
        if (cleaned) placement.angle = cleaned;
        else delete placement.angle;
      });
    },
  }),
};
