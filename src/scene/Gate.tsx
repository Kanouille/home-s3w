// Une porte : la présence d'un lieu dans un autre, ou la porte de retour.

import { Billboard, MeshPortalMaterial } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { createContext, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { CanvasTexture, CircleGeometry, Color, type Mesh, type Object3D } from 'three';
import { groundUnder, positionOf, type Spot } from '../domain/blocks';
import type { Id, Size } from '../domain/document';
import { CELL, GATE_HEIGHT, GATE_WIDTH, gateDepth, LEVEL_HEIGHT, toWorld } from '../domain/layout';
import { t } from '../messages/fr';
import type { Target } from '../state/ui';
import { DANGER, HELD, SELECTED, type Entry } from './entry';
import { BlocksContext, grabbed, hoverHandlers, useDrag, useGlide, useRotate, withButtons } from './gestures';
import { Anchor, ShortcutBadge } from './Items';
import { DestinationSetting, useDark, usePlaceLook } from './Setting';
import { gateGeometries, gateShape } from './shapes';
import { labelTexture, onTextureChange, palette, photoTexture, veilTexture } from './textures';

/** Point où se trouve, dans le lieu d'arrivée, la porte qu'on vient de franchir. */
export const ENTRY = [0, 0, 15] as const;

/** Fourni par la scène : lance la traversée d'une porte vers le bout d'un chemin. */
export const TravelContext = createContext<(portal: Object3D, trail: Id[]) => void>(() => {});

const BASE = new CircleGeometry(0.95, 40).rotateX(-Math.PI / 2);
const WHITE = new Color('#ffffff');
const REST_COLOR = '#8a8d9a';

/**
 * La taille est dans la géométrie et non dans l'échelle : le lieu vu à travers la porte, et la
 * traversée, ne sont pas déformés.
 */
function useGateGeometry([sx, sy, sz]: Size, shape: string | undefined) {
  const known = gateShape(shape);
  const geometry = useMemo(
    () => gateGeometries(known, GATE_WIDTH * sx, GATE_HEIGHT * sy, gateDepth(sz)),
    [known, sx, sy, sz],
  );
  useEffect(
    () => () => {
      geometry.portal.dispose();
      geometry.frame.dispose();
    },
    [geometry],
  );
  return geometry;
}

/** Image d'une porte fermée, recadrée pour couvrir width × height ; undefined tant qu'elle n'est pas prête. */
function useCover(image: string | undefined, width: number, height: number) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => (image ? onTextureChange(redraw) : undefined), [image]);
  const photo = image ? photoTexture(image) : null;
  const map = photo && !(photo.map instanceof CanvasTexture) ? photo.map : undefined;
  const aspect = photo?.aspect ?? 1;
  const cover = useMemo(() => {
    if (!map) return undefined;
    // Les coordonnées de texture de la porte sont en unités de scène : x centré, y depuis le sol.
    const texture = map.clone();
    const wanted = width / height;
    if (aspect > wanted) {
      texture.repeat.set(wanted / aspect / width, 1 / height);
      texture.offset.set(0.5, 0);
    } else {
      texture.repeat.set(1 / width, aspect / wanted / height);
      texture.offset.set(0.5, 0.5 - (0.5 * aspect) / wanted);
    }
    texture.needsUpdate = true;
    return texture;
  }, [map, aspect, width, height]);
  useEffect(() => () => cover?.dispose(), [cover]);
  return cover;
}

type GateLook = Omit<Entry, 'placement' | 'detail' | 'broken'>;

interface GateProps {
  entry: GateLook;
  /** Seconde ligne de l'étiquette. */
  subtitle: string;
  detail: string;
  target: Target;
  /** Où elle mène ; null : raccourci rompu. */
  trail: Id[] | null;
  isShortcut?: boolean;
  /** Radians. */
  angle: number;
  /** Allumée : elle mène à un résultat de la recherche. */
  hot?: boolean;
  onDrop?: (spot: Spot) => void;
  onTurn?: (degrees: number) => void;
  onTap: (e: ThreeEvent<PointerEvent>, enter: () => void) => void;
}

export function Gate(props: GateProps) {
  return props.trail ? (
    <OpenGate {...props} trail={props.trail} />
  ) : (
    <GateBody {...props} color={REST_COLOR} />
  );
}

/** Une porte sans couleur choisie prend celle du lieu où elle mène. */
function OpenGate(props: GateProps & { trail: Id[] }) {
  const dark = useDark();
  const { look } = usePlaceLook(props.trail);
  const { hue, color, tint } = look;
  const frame = useMemo(() => palette({ hue, color, tint }, dark).frame, [hue, color, tint, dark]);
  return <GateBody {...props} color={props.entry.color ?? color ?? frame} />;
}

function GateBody({
  entry,
  subtitle,
  detail,
  target,
  trail,
  isShortcut,
  angle,
  hot,
  onDrop,
  onTurn,
  onTap,
  color,
}: GateProps & { color: string }) {
  const dark = useDark();
  const travel = useContext(TravelContext);
  const portal = useRef<Mesh>(null);
  const [hovered, setHovered] = useState(false);
  /** Franchie : elle reste ouverte pendant la traversée. */
  const [entering, setEntering] = useState(false);
  const enter = () => {
    if (!trail || !portal.current) return;
    setEntering(true);
    travel(portal.current, trail);
  };
  const { size, armed, held, picked, selected, dim } = entry;
  const height = GATE_HEIGHT * size[1];
  const width = GATE_WIDTH * size[0];
  const geometry = useGateGeometry(size, entry.shape);
  const drag = useDrag({
    spot: entry.spot,
    grabY: height / 2,
    // La porte de retour ne retient qu'une case : elle reste au sol.
    lands: target.kind === 'return' ? 'on-floor' : 'on-top',
    onDrop: (spot) => onDrop?.(spot),
    onTap: (e) => onTap(e, enter),
  });
  const blocks = useContext(BlocksContext);
  const turn = useRotate(angle, onTurn);
  const position = positionOf(drag.live ?? entry.spot);
  const [x, y, z] = toWorld(position);
  /** Hauteur au-dessus de ce qui est dessous : le sol, ou un cube. */
  const lift = y - groundUnder(blocks, position) * LEVEL_HEIGHT;
  const ref = useGlide([x, y, z], !!drag.live);
  const cover = useCover(entry.image, width, height);
  const label = labelTexture(entry.name, armed ? t.done.armedLabel : subtitle, dark);

  // Sans déplacement permis, un simple appui suffit à la franchir.
  const base = onDrop
    ? drag.handlers
    : {
        onPointerDown(e: ThreeEvent<PointerEvent>) {
          if (e.button !== 0) return;
          e.stopPropagation();
          grabbed.event = e.nativeEvent;
        },
        onPointerUp(e: ThreeEvent<PointerEvent>) {
          if (e.button !== 0) return;
          e.stopPropagation();
          onTap(e, enter);
        },
      };
  const handlers = {
    ...withButtons(
      {
        onPointerDown: (e) => void (turn.down(e) || base.onPointerDown?.(e)),
        onPointerMove: (e) => void (turn.move(e) || (onDrop && drag.handlers.onPointerMove?.(e))),
        onPointerUp: (e) => void (turn.up(e) || base.onPointerUp?.(e)),
        onPointerCancel: () => void (turn.cancel() || (onDrop && drag.handlers.onPointerCancel?.())),
      },
      target,
      enter,
    ),
    ...hoverHandlers(entry.name, detail, target, setHovered),
  };

  const frame = armed ? DANGER : selected ? SELECTED : held ? HELD : color;
  const glow = hot || hovered || !!drag.live || turn.live !== null || armed || picked || selected;
  const faded = dim || held || !trail;
  const opacity = dim ? 0.2 : held ? 0.35 : trail ? 1 : 0.5;
  const veil = useMemo(() => new Color(frame).lerp(WHITE, dark ? 0.55 : 0.72), [frame, dark]);
  const depth = gateDepth(size[2]);
  return (
    <group ref={ref} rotation={[0, turn.live ?? angle, 0]}>
      <mesh geometry={BASE} position={[0, 0.012, 0]} scale={[size[0], 1, Math.max(1, size[2] * 0.6)]}>
        <meshBasicMaterial
          color={frame}
          transparent
          opacity={selected ? 0.7 : faded ? 0.06 : 0.22}
          depthWrite={false}
        />
      </mesh>
      <mesh geometry={geometry.frame}>
        <meshStandardMaterial
          color={frame}
          emissive={frame}
          emissiveIntensity={glow ? 0.7 : 0.08}
          transparent={faded}
          opacity={opacity}
          roughness={0.4}
        />
      </mesh>
      {/* userData.height : suivie par la caméra pendant la traversée (Camera.tsx). */}
      <mesh
        ref={portal}
        geometry={geometry.portal}
        position={[0, 0, 0.002]}
        userData={{ height }}
        {...handlers}
      >
        {trail && (hovered || entering) ? (
          // Une seule porte à la fois est rendue en direct : celle qu'on survole ou qu'on franchit.
          <MeshPortalMaterial resolution={512}>
            <group position={[-ENTRY[0], -ENTRY[1], -ENTRY[2]]}>
              <DestinationSetting trail={trail} />
            </group>
          </MeshPortalMaterial>
        ) : (
          <meshBasicMaterial
            key={cover ? 'cover' : 'veil'}
            map={cover ?? veilTexture()}
            color={cover ? (held ? '#9a9a9a' : '#ffffff') : veil}
            transparent={faded}
            opacity={opacity}
            depthWrite={false}
            toneMapped={false}
          />
        )}
      </mesh>
      {isShortcut && <ShortcutBadge position={[-width / 2 + 0.2, 0.2, 0.05]} broken={!trail} scale={1.6} />}
      <Billboard position={[0, height + 0.55, 0]}>
        <mesh scale={[0.6 * label.aspect, 0.6, 1]} raycast={() => null}>
          <planeGeometry />
          <meshBasicMaterial
            map={label.map}
            transparent
            opacity={opacity}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      </Billboard>
      {lift > 0.01 && (
        <>
          {/* En hauteur : une plateforme la porte. */}
          <mesh position={[0, -0.045, -depth / 2]} raycast={() => null}>
            <boxGeometry args={[(GATE_WIDTH + 0.6) * size[0], 0.08, Math.max(CELL * 0.9, depth + 0.9)]} />
            <meshStandardMaterial
              color={frame}
              transparent
              opacity={faded ? 0.08 : 0.3}
              roughness={0.5}
              depthWrite={false}
            />
          </mesh>
          <Anchor height={lift} color={color} active={!!drag.live} />
        </>
      )}
    </group>
  );
}
