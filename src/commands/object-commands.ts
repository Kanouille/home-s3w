// Éléments et ce qu'ils partagent avec les lieux : apparence, tags, suppression partout.

import type { FieldValue, Id, Item, SeuilDocument, Taggable } from '../domain/document';
import { newId } from '../domain/document';
import type { Spot } from '../domain/blocks';
import { cleanImage } from '../domain/assets';
import { cleanBlockSize, cleanColor, cleanSize, FRAME_SHAPES, ITEM_SHAPES } from '../domain/geometry';
import { cleanFields, ITEM_TYPES, shapesOf, titleFor, typeOf } from '../domain/item-types';
import { attach, detach, instancesOf, isBlock } from '../domain/placements';
import { canLink, linkBack, linkedIds, relationFields } from '../domain/relations';
import { readCellFor, settle, shownLayout } from './arrange';
import { command, refuse } from './command';
import { cell, getItem, getPlace, getTargets, getTerm, size, targetRefs } from './lookup';
import { s } from './schema';

const color = s.nullable(s.string('#rrggbb'));
const image = s.nullable(s.string('adresse http(s) ou référence asset:…'));

/** null efface ; absent, rien ne change ; illisible, refus. */
export function applyStyle(object: Taggable, style: { color?: string | null; image?: string | null }): void {
  const clean = { color: cleanColor, image: cleanImage };
  for (const key of ['color', 'image'] as const) {
    const value = style[key];
    if (value === undefined) continue;
    if (value === null) delete object[key];
    else object[key] = clean[key](value) ?? refuse('invalid-params', key);
  }
}

function readFields(typeId: string, source: Record<string, unknown>): Record<string, FieldValue> {
  const type = typeOf(typeId) ?? refuse('unknown-type', typeId);
  const result = cleanFields(type, source, true);
  if (!result.ok) refuse(result.reason === 'missing' ? 'field-missing' : 'field-invalid', result.field);
  return result.fields;
}

/** Relations d'un élément avant sa modification. */
const linksOf = (item: Item): Record<string, Id[]> =>
  Object.fromEntries(relationFields(item.type).map(({ key }) => [key, [...linkedIds(item, key)]]));

/** Vérifie les relations d'un élément, puis les reporte à l'autre bout si elles sont réciproques. */
function saveLinks(doc: SeuilDocument, item: Item, before?: Record<string, Id[]>) {
  for (const field of relationFields(item.type)) {
    const wrong = linkedIds(item, field.key).find((id) => !canLink(doc.items, item.id, field, id));
    if (wrong) refuse('field-invalid', field.key);
  }
  linkBack(doc.items, item, before);
}

const draft = s.object({
  type: s.string(`type d’élément : ${ITEM_TYPES.map(({ id }) => id).join(', ')}`),
  title: s.optional(s.string()),
  fields: s.record('champs du type'),
  color,
  image,
  tags: s.optional(s.list(s.id('terme du thésaurus'), 0)),
  size: s.optional(size),
  shape: s.optional(s.oneOf(...new Set([...ITEM_SHAPES, ...FRAME_SHAPES]))),
});

export const objectCommands = {
  'item.create': command({
    summary: 'Crée des éléments dans un lieu, autour d’une case si elle est donnée.',
    params: s.object({ placeId: s.id(), items: s.list(draft), at: s.optional(cell) }),
    run(doc, { placeId, items, at }) {
      getPlace(doc, placeId);
      const shown = at && shownLayout(doc, placeId);
      const created = items.map((source) => {
        const fields = readFields(source.type, source.fields);
        const item: Item = {
          id: newId(),
          type: source.type,
          title: titleFor(typeOf(source.type), source.title, fields),
          fields,
          tags: (source.tags ?? []).map((id) => getTerm(doc, id).id),
        };
        applyStyle(item, source);
        doc.items[item.id] = item;
        saveLinks(doc, doc.items[item.id]);
        const isBlockType = typeOf(source.type)?.display === 'block';
        const itemSize = (isBlockType ? cleanBlockSize : cleanSize)(source.size);
        const { shape } = source;
        if (shape && !shapesOf(typeOf(source.type)).includes(shape)) refuse('invalid-params', 'shape');
        const placement = attach(doc, placeId, {
          target: { kind: 'item', id: item.id },
          kind: 'instance',
          ...(itemSize && { size: itemSize }),
          ...(shape && { shape }),
        });
        return { itemId: item.id, placementId: placement.id };
      });
      if (at && shown) {
        const spots = created.map(({ placementId: id }): [Id, Spot] => [
          id,
          { cell: readCellFor(isBlock(doc, doc.placements[id]), at) },
        ]);
        settle(doc, placeId, new Map(spots), shown);
      }
      return { created };
    },
  }),

  'item.update': command({
    summary:
      'Modifie le titre ou des champs d’éléments. Un champ à null est effacé, un champ absent ne change pas.',
    params: s.object({
      items: s.list(
        s.object({
          id: s.id(),
          title: s.optional(s.string()),
          fields: s.optional(s.record('champs modifiés')),
        }),
      ),
    }),
    run(doc, { items }) {
      for (const { id, title, fields } of items) {
        const item = getItem(doc, id);
        if (fields) {
          const merged = Object.fromEntries(
            Object.entries({ ...item.fields, ...fields }).filter(([, value]) => value !== null),
          );
          const before = linksOf(item);
          item.fields = readFields(item.type, merged);
          saveLinks(doc, item, before);
        }
        // Un titre vidé reprend celui que le type déduit des champs.
        if (title !== undefined) item.title = titleFor(typeOf(item.type), title, item.fields);
      }
    },
  }),

  'object.style': command({
    summary: 'Change la couleur ou l’image associée d’éléments et de lieux, partout où ils sont présents.',
    params: s.object({ targets: targetRefs, color, image }),
    run(doc, { targets, ...style }) {
      for (const object of getTargets(doc, targets)) applyStyle(object, style);
    },
  }),

  'object.tag': command({
    summary: 'Ajoute et retire des termes du thésaurus à des éléments et des lieux.',
    params: s.object({
      targets: targetRefs,
      add: s.optional(s.list(s.id(), 0)),
      remove: s.optional(s.list(s.id(), 0)),
    }),
    run(doc, { targets, add = [], remove = [] }) {
      for (const id of add) getTerm(doc, id);
      for (const object of getTargets(doc, targets)) {
        object.tags = [...new Set([...object.tags, ...add])].filter((id) => !remove.includes(id));
      }
    },
  }),

  'object.delete': command({
    summary:
      'Supprime des éléments ou des lieux partout où ils sont présents. Les raccourcis vers eux sont rompus.',
    params: s.object({ targets: targetRefs }),
    run(doc: SeuilDocument, { targets }) {
      getTargets(doc, targets);
      if (targets.some(({ id }) => id === doc.homeId)) refuse('home-is-permanent');
      return detach(
        doc,
        targets.flatMap((target) => instancesOf(doc, target).map(({ id }) => id)),
      );
    },
  }),
};
