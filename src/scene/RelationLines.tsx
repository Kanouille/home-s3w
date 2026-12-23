// Fils entre un élément survolé et ceux qui lui sont liés. Un élément lié rangé ailleurs est relié à la
// porte de ce lieu qui y mène.

import { QuadraticBezierLine } from '@react-three/drei';
import { useMemo } from 'react';
import type { Cell, Id, SeuilDocument } from '../domain/document';
import { FLOAT_HEIGHT, toWorld } from '../domain/layout';
import { placementsIn, placesWithin } from '../domain/placements';
import { relationsOf } from '../domain/relations';
import { termOf } from '../domain/tag-places';
import { useHover, useUi } from '../state/ui';

type Point = [number, number, number];

interface Thread {
  id: Id;
  to: Point;
  /** Vers une porte : l'élément lié est derrière. */
  through: boolean;
}

function threadsFrom(doc: SeuilDocument, placeId: Id, itemId: Id, cells: ReadonlyMap<Id, Cell>): Thread[] {
  const linked = new Set(relationsOf(doc.items, itemId).map((relation) => relation.itemId));
  if (!linked.size) return [];
  const here = placementsIn(doc, placeId);
  const at = (id: Id, up: number): Point => {
    const [x, y, z] = toWorld(cells.get(id) ?? [0, 0, 0]);
    return [x, y + up, z];
  };
  const threads: Thread[] = [];
  for (const { id, target } of here) {
    if (target.kind === 'item' && linked.delete(target.id))
      threads.push({ id, to: at(id, FLOAT_HEIGHT), through: false });
  }
  if (!linked.size) return threads;
  for (const { id, target } of here) {
    if (target.kind !== 'place' || !doc.places[target.id] || termOf(target.id)) continue;
    const leads = [...placesWithin(doc, target.id)].some((inside) =>
      placementsIn(doc, inside).some((p) => p.kind === 'instance' && linked.has(p.target.id)),
    );
    if (leads) threads.push({ id, to: at(id, FLOAT_HEIGHT), through: true });
  }
  return threads;
}

interface RelationLinesProps {
  doc: SeuilDocument;
  placeId: Id;
  cells: ReadonlyMap<Id, Cell>;
  color: string;
}

export function RelationLines({ doc, placeId, cells, color }: RelationLinesProps) {
  const hovered = useHover(({ hover }) => (hover?.target.kind === 'placement' ? hover.target.id : null));
  const opened = useUi(({ panel }) => (panel?.kind === 'placement' ? panel.id : null));
  const id = [hovered, opened].find(
    (candidate) => candidate && doc.placements[candidate]?.placeId === placeId,
  );
  const target = id ? doc.placements[id].target : undefined;
  const itemId = target?.kind === 'item' ? target.id : undefined;
  const threads = useMemo(
    () => (itemId ? threadsFrom(doc, placeId, itemId, cells) : []),
    [doc, placeId, itemId, cells],
  );
  if (!id || !threads.length) return null;
  const [x, y, z] = toWorld(cells.get(id) ?? [0, 0, 0]);
  const from: Point = [x, y + FLOAT_HEIGHT, z];
  return threads
    .filter((thread) => thread.id !== id)
    .map(({ id: key, to, through }) => {
      const rise = 0.4 + Math.hypot(to[0] - from[0], to[2] - from[2]) * 0.18;
      const mid: Point = [(from[0] + to[0]) / 2, Math.max(from[1], to[1]) + rise, (from[2] + to[2]) / 2];
      return (
        <QuadraticBezierLine
          key={`${id}-${key}`}
          start={from}
          mid={mid}
          end={to}
          color={color}
          lineWidth={3}
          dashed={through}
          dashSize={0.22}
          gapSize={0.14}
          transparent
          opacity={0.9}
          depthTest={false}
          renderOrder={10}
          raycast={() => null}
        />
      );
    });
}
