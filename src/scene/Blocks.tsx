// Cubes de décor. En mode Naviguer, la souris passe au travers ; en mode Modifier, on les saisit.

import { Billboard } from '@react-three/drei';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { BoxGeometry, CanvasTexture, Vector3, type BufferGeometry } from 'three';
import {
  fitBlock,
  isHollow,
  isSupported,
  opacityOf,
  sameCell,
  snapBlock,
  stackLevel,
  type Block as Box,
} from '../domain/blocks';
import type { Cell, Size } from '../domain/document';
import { CELL, LEVEL_HEIGHT, toWorld } from '../domain/layout';
import { isZoneActive, useUi } from '../state/ui';
import { DANGER, HELD, SELECTED, type ItemEntry } from './entry';
import {
  aimLevel,
  aimVertically,
  BlocksContext,
  capture,
  FloorContext,
  hideHover,
  listenPageKeys,
  movedSince,
  release,
  showHover,
  useGlide,
  withButtons,
  type Controls,
  type Handlers,
  type PointerEv,
} from './gestures';
import { Label } from './Items';
import { isFaceted, volumeGeometry } from './shapes';
import { onTextureChange, photoTexture, type Palette } from './textures';

const UNIT = new Map<string, BufferGeometry>();
/** Forme ramenée à un volume de 1 × 1 × 1, posé sur sa base. Partagée, jamais libérée. */
function unitGeometry(shape: string): BufferGeometry {
  let geometry = UNIT.get(shape);
  if (!geometry) {
    geometry = volumeGeometry(shape).clone();
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    const size = box.getSize(new Vector3());
    const center = box.getCenter(new Vector3());
    geometry
      .translate(-center.x, -box.min.y, -center.z)
      .scale(1 / size.x, 1 / size.y, 1 / size.z)
      .computeBoundingSphere();
    UNIT.set(shape, geometry);
  }
  return geometry;
}

/** Boîte dont chaque face montre l'image entière, recadrée sans la déformer. */
function pictureBox([w, h, d]: Size, aspect: number): BufferGeometry {
  const geometry = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const uv = geometry.getAttribute('uv');
  const sides = [d / h, d / h, w / d, w / d, w / h, w / h]; // ordre des faces : ±x, ±y, ±z
  for (let i = 0; i < uv.count; i++) {
    const wanted = sides[Math.floor(i / 4)];
    const across = Math.min(1, wanted / aspect);
    const up = Math.min(1, aspect / wanted);
    uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) * across, 0.5 + (uv.getY(i) - 0.5) * up);
  }
  return geometry;
}

function useBlockShape(shape: string, size: Size, image: string | undefined) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => (image ? onTextureChange(redraw) : undefined), [image]);
  const photo = image ? photoTexture(image) : null;
  // Tant que l'image charge, le cube garde sa couleur.
  const map = photo && !(photo.map instanceof CanvasTexture) ? photo.map : null;
  const aspect = photo?.aspect ?? 1;
  const [w, h, d] = size;
  const picture = useMemo(
    () => (map && shape === 'cube' ? pictureBox([w, h, d], aspect) : null),
    [map, shape, w, h, d, aspect],
  );
  useEffect(() => () => picture?.dispose(), [picture]);
  return { map, geometry: picture ?? unitGeometry(shape) };
}

/**
 * Glisser un cube, au quart de case. Il monte sur ceux qui portent, ou passe dessous s'il y a la place.
 * Maj, ou Page ↑ ↓ pendant l'appui : hauteur libre, au quart de niveau.
 */
function useBlockDrag(
  id: string,
  cell: Cell,
  size: Size,
  isSolid: boolean,
  onDrop: (cell: Cell) => void,
  onTap: (e: PointerEv) => void,
) {
  const [live, setLive] = useState<Cell | null>(null);
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as Controls;
  const floor = useContext(FloorContext)!;
  const blocks = useContext(BlocksContext);
  const others = useMemo<Box[]>(() => blocks.filter((block) => block.id !== id), [blocks, id]);
  /** Appui en cours : où il a commencé, et quel point du cube est tenu. */
  const press = useRef<{ x: number; y: number; grab: Vector3; base: number } | null>(null);
  const moving = useRef(false);
  const current = useRef(cell);
  current.current = live ?? cell;
  const stopKeys = useRef<(() => void) | null>(null);
  useEffect(() => () => stopKeys.current?.(), []);

  const show = (next: Cell) => {
    moving.current = true;
    document.body.style.cursor = 'grabbing';
    current.current = fitBlock(floor, next, size);
    setLive(current.current);
  };
  const lift = (level: number) => {
    const [x, , z] = current.current;
    show([x, level, z]);
    if (press.current) press.current.base = current.current[1];
  };
  const end = () => {
    stopKeys.current?.();
    stopKeys.current = null;
    press.current = null;
    moving.current = false;
    release(controls);
  };
  const handlers: Handlers = {
    onPointerDown(e) {
      if (e.button !== 0) return;
      capture(e, controls);
      press.current = {
        x: e.clientX,
        y: e.clientY,
        grab: e.point.clone().sub(new Vector3(...toWorld(cell))),
        // Suspendu, il garde sa hauteur ; posé, il redescend en quittant ce qui le porte.
        base: isSupported(others, cell, size) ? 0 : cell[1],
      };
      stopKeys.current = listenPageKeys((step) => lift(snapBlock(current.current, size)[1] + step / 4));
    },
    onPointerMove(e) {
      const { current: held } = press;
      if (!held) return;
      e.stopPropagation();
      if (!moving.current && !movedSince(held, e)) return;
      if (e.shiftKey) {
        const through = new Vector3(...toWorld(current.current)).add(held.grab);
        const aimed = aimVertically(e, camera, through);
        if (aimed) lift(snapBlock([0, (aimed.y - held.grab.y) / LEVEL_HEIGHT, 0], size)[1]);
        return;
      }
      const aimed = aimLevel(e, held.base * LEVEL_HEIGHT + held.grab.y);
      if (!aimed) return;
      const x = (aimed.x - held.grab.x) / CELL;
      const z = (aimed.z - held.grab.z) / CELL;
      const [sx, , sz] = snapBlock([x, 0, z], size);
      const next = fitBlock(floor, [sx, held.base, sz], size);
      const level = isSolid ? stackLevel(others, next, size, held.base) : held.base;
      // Plus de place au-dessus : il traverse.
      show([next[0], level + size[1] <= floor.levels ? level : held.base, next[2]]);
    },
    onPointerUp(e) {
      if (!press.current) return;
      e.stopPropagation();
      (e.target as unknown as Element).releasePointerCapture(e.pointerId);
      const moved = moving.current;
      end();
      if (!moved) return onTap(e);
      if (live && !sameCell(live, cell)) onDrop(live);
      setLive(null);
    },
    onPointerCancel() {
      end();
      setLive(null);
    },
  };
  return { live, handlers, isHeld: () => !!press.current };
}

interface BlockProps {
  entry: ItemEntry;
  colors: Palette;
  onDrop: (cell: Cell) => void;
  onTap: (e: ThreeEvent<PointerEvent>) => void;
}

export function BlockEntity({ entry, colors, onDrop, onTap }: BlockProps) {
  const { spot, size, name, detail, armed, selected, picked, held, dim } = entry;
  const { id } = entry.placement;
  const shape = entry.shape ?? 'cube';
  const isEditing = useUi((s) => s.mode === 'edit');
  const [hovered, setHovered] = useState(false);
  const floor = useContext(FloorContext)!;
  const opacity = entry.opacity ?? opacityOf(entry.item);
  const cell = fitBlock(floor, spot.cell, size); // la taille en cours de réglage peut dépasser
  const drag = useBlockDrag(id, cell, size, !isHollow(opacity, size), onDrop, onTap);
  const position = toWorld(drag.live ?? cell);
  const ref = useGlide(position, !!drag.live);
  const { map, geometry } = useBlockShape(shape, size, entry.image);
  const target = { kind: 'placement', id } as const;
  /** Appui avec Ctrl ou l'outil Zone : un clic sélectionne, un glisser trace une zone. */
  const zonePress = useRef<{ x: number; y: number } | null>(null);

  const leave = () => {
    if (!hovered) return;
    setHovered(false);
    hideHover();
  };
  const leaveRef = useRef(leave);
  leaveRef.current = leave;
  useEffect(() => {
    if (!isEditing) leaveRef.current();
  }, [isEditing]);
  useEffect(() => () => leaveRef.current(), []);

  /** À travers un cube translucide, c'est ce qu'on voit derrière qui répond. */
  const letsThrough = (e: PointerEv) =>
    !drag.isHeld() &&
    opacity < 1 &&
    e.intersections.some(({ eventObject: { userData } }) => !userData.isBlock && !userData.isGround);
  const base = withButtons(drag.handlers, target, () => {});
  const handlers = {
    onPointerDown(e: PointerEv) {
      if (letsThrough(e)) return;
      if (e.button === 0 && (isZoneActive() || e.ctrlKey || e.metaKey)) {
        e.stopPropagation();
        zonePress.current = { x: e.clientX, y: e.clientY };
      } else base.onPointerDown?.(e);
    },
    onPointerMove(e: PointerEv) {
      if (letsThrough(e)) return leave();
      e.stopPropagation();
      if (!hovered) {
        setHovered(true);
        showHover(name, detail, target);
      }
      base.onPointerMove?.(e);
    },
    onPointerUp(e: PointerEv) {
      if (letsThrough(e)) return;
      const from = zonePress.current;
      zonePress.current = null;
      if (!from || e.button !== 0) return base.onPointerUp?.(e);
      e.stopPropagation();
      if (!movedSince(from, e)) onTap(e);
    },
    onPointerCancel: base.onPointerCancel,
    onPointerOut: leave,
  };

  const glow = armed ? DANGER : selected ? SELECTED : picked || hovered ? colors.accent : null;
  const shown = opacity * (dim ? 0.15 : held ? 0.3 : 1);
  const color = held ? HELD : map ? '#ffffff' : (entry.color ?? colors.frame);
  const [w, h, d] = size;
  const faceted = isFaceted(shape);
  const title = entry.item?.title;
  return (
    <group ref={ref}>
      <mesh
        geometry={geometry}
        scale={[w * CELL, h * LEVEL_HEIGHT, d * CELL]}
        // Avant ce qu'il contient, pour ne pas le voiler.
        renderOrder={shown < 1 ? -1 : 0}
        userData={{ isBlock: true }}
        {...(isEditing ? handlers : {})}
      >
        <meshStandardMaterial
          key={`${faceted}|${!!map}|${shown < 1}`} // figés à la création du matériau
          map={map}
          flatShading={faceted}
          color={color}
          emissive={glow ?? '#000000'}
          emissiveIntensity={!glow ? 0 : armed || selected ? 0.5 : 0.22}
          transparent={shown < 1}
          opacity={shown}
          depthWrite={shown === 1}
          roughness={0.75}
        />
      </mesh>
      {drag.live && position[1] > 0 && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01 - position[1], 0]} raycast={() => null}>
          <planeGeometry args={[w * CELL, d * CELL]} />
          <meshBasicMaterial color={colors.accent} transparent opacity={0.3} depthWrite={false} />
        </mesh>
      )}
      {(title || armed) && (
        <Billboard position={[0, 0.2, (d * CELL) / 2 + 0.15]}>
          <Label text={name} armed={armed} y={0} height={0.3} opacity={dim ? 0.15 : 1} />
        </Billboard>
      )}
    </group>
  );
}
