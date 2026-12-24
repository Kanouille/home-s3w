// Lieux très remplis : un historique importé compte des milliers de liens. Les plus proches de la caméra
// sont dessinés en entier ; les autres ne sont que des volumes, un seul appel de dessin par forme.

import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Color, Matrix4, Quaternion, Vector3, type InstancedMesh } from 'three';
import { ITEM_SHAPES, knownShape } from '../domain/geometry';
import { typeOf } from '../domain/item-types';
import { positionOf } from '../domain/blocks';
import { FLOAT_HEIGHT, toWorld } from '../domain/layout';
import { DANGER, SELECTED, type ItemEntry } from './entry';
import {
  hideHover,
  isMiddleClick,
  movedSince,
  openContextMenu,
  pressMiddle,
  rightClick,
  showHover,
} from './gestures';
import { isFaceted, volumeGeometry } from './shapes';
import type { Palette } from './textures';

/** Au-delà, un lieu est dessiné ainsi. */
export const CROWD = 250;
const NEAREST = 160;

interface CrowdProps {
  entries: ItemEntry[];
  colors: Palette;
  renderNear: (entry: ItemEntry) => React.ReactNode;
  onTap: (entry: ItemEntry, e: ThreeEvent<PointerEvent>) => void;
  onMiddle: (entry: ItemEntry) => void;
}

export function Crowd({ entries, colors, renderNear, onTap, onMiddle }: CrowdProps) {
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  const [near, setNear] = useState<ReadonlySet<number>>(() => new Set());
  const pickedFrom = useRef(new Vector3(Infinity, 0, 0));
  const positions = useMemo(
    () =>
      entries.map(({ spot }) => {
        const [x, y, z] = toWorld(positionOf(spot));
        return new Vector3(x, y + FLOAT_HEIGHT, z);
      }),
    [entries],
  );
  const byShape = useMemo(() => {
    const groups = new Map<string, number[]>();
    entries.forEach(({ item, shape }, i) => {
      const flat = item && (typeOf(item.type)?.display ?? 'volume') !== 'volume';
      const key = flat ? 'sphere' : knownShape(ITEM_SHAPES, shape);
      const group = groups.get(key);
      if (group) group.push(i);
      else groups.set(key, [i]);
    });
    return [...groups];
  }, [entries]);

  const pickNearest = () => {
    pickedFrom.current.copy(camera.position);
    const distances = positions.map((p, i) => [p.distanceToSquared(camera.position), i] as const);
    const nearest = new Set(
      distances
        .sort((a, b) => a[0] - b[0])
        .slice(0, NEAREST)
        .map(([, i]) => i),
    );
    setNear((known) =>
      known.size === nearest.size && [...nearest].every((i) => known.has(i)) ? known : nearest,
    );
  };
  useFrame(() => {
    if (camera.position.distanceToSquared(pickedFrom.current) >= 1) pickNearest();
  });
  useEffect(() => {
    pickNearest();
    invalidate();
  }, [positions]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {byShape.map(([shape, indices]) => (
        <FarItems key={shape} {...{ shape, indices, entries, positions, near, colors, onTap, onMiddle }} />
      ))}
      {entries.map((entry, i) => near.has(i) && renderNear(entry))}
    </>
  );
}

const matrix = new Matrix4();
const noRotation = new Quaternion();
const scale = new Vector3();

function FarItems({
  shape,
  indices,
  entries,
  positions,
  near,
  colors,
  onTap,
  onMiddle,
}: Omit<CrowdProps, 'renderNear'> & {
  shape: string;
  indices: number[];
  positions: Vector3[];
  near: ReadonlySet<number>;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const mesh = useRef<InstancedMesh>(null);
  const down = useRef<{ x: number; y: number } | null>(null);
  const hovered = useRef<number | null>(null);

  useLayoutEffect(() => {
    const instances = mesh.current;
    if (!instances) return;
    const background = new Color(colors.bg);
    const color = new Color();
    indices.forEach((index, n) => {
      const entry = entries[index];
      if (near.has(index)) scale.setScalar(0);
      else scale.set(...entry.size).multiplyScalar(entry.scale);
      instances.setMatrixAt(n, matrix.compose(positions[index], noRotation, scale));
      color.set(
        entry.armed
          ? DANGER
          : entry.selected
            ? SELECTED
            : entry.picked
              ? colors.accent
              : (entry.color ?? colors.orb),
      );
      if (entry.dim || entry.held) color.lerp(background, 0.8);
      instances.setColorAt(n, color);
    });
    instances.instanceMatrix.needsUpdate = true;
    if (instances.instanceColor) instances.instanceColor.needsUpdate = true;
    instances.boundingSphere = null; // recalculée au prochain survol
    invalidate();
  }, [indices, entries, positions, near, colors, invalidate]);

  const entryAt = (e: ThreeEvent<PointerEvent>) =>
    e.instanceId === undefined ? undefined : entries[indices[e.instanceId]];
  const targetOf = (entry: ItemEntry) => ({ kind: 'placement', id: entry.placement.id }) as const;

  return (
    <instancedMesh
      key={indices.length}
      ref={mesh}
      args={[volumeGeometry(shape, true), undefined, indices.length]}
      frustumCulled={false}
      onPointerDown={(e) => {
        if (e.button === 2 && entryAt(e)) {
          e.stopPropagation();
          rightClick.down = { x: e.clientX, y: e.clientY };
        } else if (e.button === 1) pressMiddle(e);
        else if (e.button === 0) down.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={(e) => {
        const entry = entryAt(e);
        if (e.button === 2) return void (entry && openContextMenu(e, targetOf(entry)));
        if (isMiddleClick(e)) {
          e.stopPropagation();
          return entry && onMiddle(entry);
        }
        const from = down.current;
        down.current = null;
        // Un appui avec mouvement était une rotation de la vue.
        if (!from || !entry || e.button !== 0 || movedSince(from, e)) return;
        e.stopPropagation();
        onTap(entry, e);
      }}
      onPointerMove={(e) => {
        const entry = entryAt(e);
        if (!entry || hovered.current === e.instanceId) return;
        e.stopPropagation();
        hovered.current = e.instanceId!;
        showHover(entry.name, entry.detail, targetOf(entry));
      }}
      onPointerOut={() => {
        hovered.current = null;
        hideHover();
      }}
    >
      <meshStandardMaterial
        color="#ffffff"
        transparent
        opacity={0.55}
        roughness={0.25}
        depthWrite={false}
        flatShading={isFaceted(shape)}
      />
    </instancedMesh>
  );
}
