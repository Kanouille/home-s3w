// Le cadre d'un lieu, sans son contenu : apparence, décor, fond, lumières, sol et damier.

import { useThree, type ThreeEvent } from '@react-three/fiber';
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BufferGeometry, Color, Float32BufferAttribute, Fog } from 'three';
import { buildDecor, disposeDecor, type DecorCfg } from '../decors';
import type { Cell, Id } from '../domain/document';
import { CELL, clampToFloor, onFloor, placeFloor, type Floor } from '../domain/layout';
import { resolveLook, type ResolvedLook } from '../domain/look';
import { useMediaQuery } from '../hooks/media';
import { useView } from '../state/document';
import { placeOf, useUi } from '../state/ui';
import { movedSince } from './gestures';
import { palette, type Palette } from './textures';

/** Mode clair ou sombre du lieu dessiné ; à défaut, celui du système. */
export const DarkContext = createContext<boolean | null>(null);
export function useDark(): boolean {
  const system = useMediaQuery('(prefers-color-scheme: dark)');
  return useContext(DarkContext) ?? system;
}

export interface PlaceLook {
  look: ResolvedLook;
  dark: boolean;
  colors: Palette;
}

/** Apparence d'un lieu au bout d'un chemin, réglage en cours compris. */
export function usePlaceLook(trail: readonly Id[]): PlaceLook {
  const doc = useView();
  const draft = useUi((s) => s.draft.look);
  const system = useMediaQuery('(prefers-color-scheme: dark)');
  const path = trail.join('/');
  const look = useMemo(() => resolveLook(doc, trail, draft), [doc, path, draft]); // eslint-disable-line react-hooks/exhaustive-deps
  const dark = look.mode ? look.mode === 'dark' : system;
  const { hue, color, tint } = look;
  const colors = useMemo(() => palette({ hue, color, tint }, dark), [hue, color, tint, dark]);
  return { look, dark, colors };
}

/** Fond et brouillard de la scène qui contient ce composant : la principale, ou celle d'une porte. */
function Atmosphere({ background, fog }: { background: Color | string; fog: DecorCfg['fog'] }) {
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const { color, near, far } = fog ?? {};
  useLayoutEffect(() => {
    scene.background = new Color(background);
    scene.fog = color ? new Fog(color, near, far) : null;
    invalidate();
    return () => {
      scene.background = null;
      scene.fog = null;
    };
  }, [scene, invalidate, background, color, near, far]);
  return null;
}

/** Bords des cases du sol, chacun tracé une fois. */
function gridLines(floor: Floor): BufferGeometry {
  const points: number[] = [];
  const has = (x: number, z: number) => onFloor(floor, x, z);
  const line = (x1: number, z1: number, x2: number, z2: number) =>
    points.push(x1 * CELL, 0, z1 * CELL, x2 * CELL, 0, z2 * CELL);
  for (let z = floor.minZ; z <= floor.maxZ + 1; z++) {
    for (let x = floor.minX; x <= floor.maxX + 1; x++) {
      if (has(x, z) || has(x, z - 1)) line(x - 0.5, z - 0.5, x + 0.5, z - 0.5);
      if (has(x, z) || has(x - 1, z)) line(x - 0.5, z - 0.5, x - 0.5, z + 0.5);
    }
  }
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3));
}

interface GroundProps {
  floor: Floor;
  colors: Palette;
  /** Profondeur atteinte par les rangées de débordement. */
  depth: number;
  /** Faux : un décor fournit le sol, mais celui-ci capte toujours les clics. */
  visible: boolean;
  decor?: DecorCfg;
  /** Outil Coller : la case survolée s'allume, un clic y dépose. */
  onPick?: (cell: Cell) => void;
}

function Ground({ floor, colors, depth, visible, decor, onPick }: GroundProps) {
  const [cell, setCell] = useState<Cell | null>(null);
  const down = useRef<{ x: number; y: number } | null>(null);
  const invalidate = useThree((s) => s.invalidate);
  const lines = useMemo(() => gridLines(floor), [floor]);
  useEffect(() => () => lines.dispose(), [lines]);
  const cellAt = (e: ThreeEvent<PointerEvent>) =>
    clampToFloor(floor, [Math.round(e.point.x / CELL), 0, Math.round(e.point.z / CELL)]);
  const handlers = onPick && {
    onPointerDown(e: ThreeEvent<PointerEvent>) {
      if (e.button === 0) down.current = { x: e.clientX, y: e.clientY };
    },
    onPointerUp(e: ThreeEvent<PointerEvent>) {
      const from = down.current;
      down.current = null;
      if (!from || e.button !== 0 || movedSince(from, e)) return;
      e.stopPropagation();
      onPick(cellAt(e));
    },
    onPointerMove(e: ThreeEvent<PointerEvent>) {
      setCell(cellAt(e));
      invalidate();
    },
    onPointerOut() {
      setCell(null);
      invalidate();
    },
  };
  return (
    <>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.01, -3]}
        userData={{ isGround: true }}
        {...handlers}
      >
        <circleGeometry args={[Math.max(70, depth + 40), 64]} />
        <meshBasicMaterial color={colors.floor} visible={visible} />
      </mesh>
      <lineSegments geometry={lines}>
        <lineBasicMaterial color={decor?.grid ?? colors.grid} transparent opacity={decor?.gridA ?? 0.55} />
      </lineSegments>
      {onPick && cell && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cell[0] * CELL, 0.005, cell[2] * CELL]}>
          <planeGeometry args={[CELL * 0.92, CELL * 0.92]} />
          <meshBasicMaterial color={colors.accent} transparent opacity={0.45} depthWrite={false} />
        </mesh>
      )}
    </>
  );
}

export function Setting({
  look: { look, dark, colors },
  floor,
  depth = 0,
  onPick,
}: { look: PlaceLook; floor: Floor } & Pick<Partial<GroundProps>, 'depth' | 'onPick'>) {
  const halfWidth = ((floor.maxX - floor.minX + 1) * CELL) / 2;
  const halfDepth = ((floor.maxZ - floor.minZ + 1) * CELL) / 2;
  const { decor: id, hue } = look;
  const decor = useMemo(
    () => (id ? buildDecor(id, hue ?? 230, dark, hue !== null, halfWidth, halfDepth) : null),
    [id, hue, dark, halfWidth, halfDepth],
  );
  useEffect(() => () => void (decor && disposeDecor(decor)), [decor]);
  const plainFog = useMemo(() => ({ color: new Color(colors.bg), near: 45, far: 110 }), [colors.bg]);
  return (
    <>
      <Atmosphere background={decor?.cfg.bg ?? colors.bg} fog={decor ? decor.cfg.fog : plainFog} />
      {decor ? (
        // Le décor est centré sur le damier, qui n'est pas centré sur l'origine.
        <primitive
          object={decor.group}
          position={[((floor.minX + floor.maxX) / 2) * CELL, 0, ((floor.minZ + floor.maxZ) / 2) * CELL]}
        />
      ) : (
        <>
          <hemisphereLight args={[dark ? '#c9d0ff' : '#ffffff', colors.floor, dark ? 1.4 : 2]} />
          <directionalLight position={[6, 14, 10]} intensity={dark ? 1.2 : 1.8} />
        </>
      )}
      <Ground
        floor={floor}
        colors={colors}
        depth={depth}
        visible={!decor}
        decor={decor?.cfg}
        onPick={onPick}
      />
    </>
  );
}

/** Ce que montre une porte ouverte : le cadre du lieu suivant. */
export function DestinationSetting({ trail }: { trail: readonly Id[] }) {
  const doc = useView();
  const place = doc.places[placeOf(trail)];
  const look = usePlaceLook(trail);
  const floor = useMemo(() => placeFloor(doc, place), [doc, place]);
  return <Setting look={look} floor={floor} />;
}
