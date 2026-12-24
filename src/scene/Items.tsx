// Éléments posés dans un lieu : un volume (lien), une image (photo) ou un écran (note, flux, intégration).

import { Billboard } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { CircleGeometry, Quaternion, type Group } from 'three';
import { embedSource, youtubeId } from '../browser/embeds';
import { feedOf, onFeedChange, refreshFeed } from '../browser/feeds';
import { groundUnder, positionOf, type Spot } from '../domain/blocks';
import type { Item } from '../domain/document';
import { typeOf } from '../domain/item-types';
import { toBlocks } from '../domain/markdown';
import {
  FLOAT_HEIGHT,
  LEVEL_HEIGHT,
  PICTURE_WIDTH,
  SCREEN_WIDTH,
  toWorld,
  VOLUME_DIAMETER,
} from '../domain/layout';
import { isGenerated } from '../domain/tag-places';
import { hostOf } from '../domain/urls';
import { relationLabels, t } from '../messages/fr';
import { useDoc } from '../state/document';
import { factsOf, relationGroups } from '../state/facts';
import { DANGER, HELD, SELECTED, type ItemEntry } from './entry';
import { BlocksContext, hoverHandlers, useDrag, useGlide, withButtons } from './gestures';
import { useDark } from './Setting';
import { isFaceted, pictureGeometries, pictureShape, volumeGeometry } from './shapes';
import {
  badgeTexture,
  iconTexture,
  labelTexture,
  loadImage,
  onTextureChange,
  photoTexture,
  screenTexture,
  type Palette,
  type Photo,
  type ScreenContent,
} from './textures';

/** Dans le lieu d'un tag, tout est renvoi : la flèche n'apprendrait rien. */
const hasBadge = ({ placement }: ItemEntry) => placement.kind === 'shortcut' && !isGenerated(placement.id);

const ICON = new CircleGeometry(0.3, 40);
const BADGE = new CircleGeometry(0.11, 24);
const SHADOW = new CircleGeometry(0.42, 32).rotateX(-Math.PI / 2);

export interface ItemProps {
  entry: ItemEntry;
  colors: Palette;
  onDrop: (spot: Spot) => void;
  onTap: (e: ThreeEvent<PointerEvent>) => void;
  /** Clic du milieu. */
  onMiddle: () => void;
}

/** Trait vertical et ombre sous l'objet : repèrent la case et le niveau de ce qui est en hauteur. */
export function Anchor({ height, color, active }: { height: number; color: string; active: boolean }) {
  return (
    <>
      <mesh geometry={SHADOW} position={[0, -height + 0.01, 0]}>
        <meshBasicMaterial
          color={active ? color : '#000000'}
          transparent
          opacity={active ? 0.5 : 0.14}
          depthWrite={false}
        />
      </mesh>
      {height > FLOAT_HEIGHT + 0.01 && (
        <mesh position={[0, -height / 2, 0]}>
          <cylinderGeometry args={[0.012, 0.012, height, 6]} />
          <meshBasicMaterial color={color} transparent opacity={0.45} />
        </mesh>
      )}
    </>
  );
}

/** Marque d'un raccourci : une flèche, ou une croix s'il est rompu. */
export function ShortcutBadge({
  position,
  broken,
  scale = 1,
}: {
  position: [number, number, number];
  broken: boolean;
  scale?: number;
}) {
  return (
    <mesh geometry={BADGE} position={position} scale={scale} renderOrder={5} raycast={() => null}>
      <meshBasicMaterial map={badgeTexture(broken)} transparent toneMapped={false} depthTest={false} />
    </mesh>
  );
}

export function Label({
  text,
  armed,
  y,
  height,
  opacity,
}: {
  text: string;
  armed: boolean;
  y: number;
  height: number;
  opacity: number;
}) {
  const label = labelTexture(text, armed ? t.done.armedLabel : '', useDark());
  const h = armed ? height * 1.75 : height;
  return (
    <mesh position={[0, y, 0]} scale={[h * label.aspect, h, 1]} raycast={() => null}>
      <planeGeometry />
      <meshBasicMaterial
        map={label.map}
        transparent
        opacity={opacity}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

const turned = new Quaternion();

/**
 * Tourné vers la caméra, sans se pencher s'il est upright ; accroché à un cube, du même côté que lui.
 * Un seul groupe dans les deux cas : en changer pendant un glisser ferait lâcher la souris.
 */
function Facing({ side, upright, children }: { side?: number; upright?: boolean; children: ReactNode }) {
  const ref = useRef<Group>(null);
  useFrame(({ camera }) => {
    const group = ref.current;
    if (!group) return;
    if (side !== undefined) return void group.rotation.set(0, (side * Math.PI) / 180, 0);
    group.parent!.getWorldQuaternion(turned).invert();
    camera.getWorldQuaternion(group.quaternion).premultiply(turned);
    if (upright) group.rotation.set(0, group.rotation.y, 0);
  });
  return <group ref={ref}>{children}</group>;
}

/**
 * Ce que tous les éléments ont en commun : place, glisser, survol, menu, transparence. reach : ce qui
 * dépasse derrière son centre, pour ne pas entrer dans le cube où il est accroché.
 */
function useItem({ entry, onDrop, onTap, onMiddle }: ItemProps, reach: number) {
  const [hovered, setHovered] = useState(false);
  const { spot } = entry;
  const { live, handlers } = useDrag({ spot, grabY: FLOAT_HEIGHT, lands: 'anywhere', onDrop, onTap });
  const blocks = useContext(BlocksContext);
  const position = positionOf(live ?? spot);
  const side = (live ?? spot).mount?.facing;
  const [x, y, z] = toWorld(position);
  const angle = ((side ?? 0) * Math.PI) / 180;
  const out = side === undefined ? 0 : reach + 0.01;
  const ref = useGlide([x + Math.sin(angle) * out, y + FLOAT_HEIGHT, z + Math.cos(angle) * out], !!live);
  const target = { kind: 'placement', id: entry.placement.id } as const;
  return {
    ref,
    hovered,
    dragging: !!live,
    side,
    /** Hauteur du centre au-dessus de ce qui est dessous : le sol, ou un cube. */
    height: y + FLOAT_HEIGHT - groundUnder(blocks, position) * LEVEL_HEIGHT,
    opacity: entry.dim ? 0.15 : entry.held ? 0.3 : entry.broken ? 0.5 : 1,
    handlers: {
      ...withButtons(handlers, target, onMiddle),
      ...hoverHandlers(entry.name, entry.detail, target, setHovered),
    },
  };
}

const useTextureUpdates = () => {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => onTextureChange(redraw), []);
};

function VolumeItem(props: ItemProps) {
  const { entry, colors } = props;
  const { armed, picked, selected, held, broken, color, item, scale } = entry;
  const [sx, sy, sz] = entry.size;
  const { ref, hovered, dragging, side, height, opacity, handlers } = useItem(
    props,
    (VOLUME_DIAMETER / 2) * sz * scale,
  );
  const grow = hovered || dragging ? 1.14 : 1;
  // L'icône ne se déforme pas : elle suit le plus petit côté du volume.
  const iconScale = Math.min(sx, sy, sz);
  // Étiquette sous le volume, jamais sous le sol.
  const labelY = Math.max(
    (armed ? -0.78 : -0.64) - (sy - 1) * (VOLUME_DIAMETER / 2),
    (0.25 - height) / scale,
  );
  const faceted = isFaceted(entry.shape);
  const glow = armed ? DANGER : selected ? SELECTED : picked ? colors.accent : null;
  const icon = iconTexture({
    title: entry.name,
    image: entry.image,
    url: item?.fields.url as string | undefined,
    icon: item?.fields.icon as string | undefined,
  });
  const preview = item?.fields.preview as string | undefined;
  return (
    <group ref={ref}>
      <group scale={scale}>
        <mesh geometry={volumeGeometry(entry.shape)} scale={[sx * grow, sy * grow, sz * grow]} {...handlers}>
          <meshStandardMaterial
            key={String(faceted)}
            flatShading={faceted}
            color={glow ?? (held || broken ? HELD : (color ?? colors.orb))}
            emissive={glow ?? '#000000'}
            emissiveIntensity={glow ? 0.6 : 0}
            transparent
            opacity={(glow ? 0.7 : color || colors.tint ? 0.5 : 0.32) * opacity}
            roughness={0.15}
            metalness={0.1}
            depthWrite={false}
          />
        </mesh>
        <Facing side={side}>
          <mesh geometry={ICON} scale={iconScale * grow} raycast={() => null}>
            <meshBasicMaterial map={icon} transparent opacity={opacity} toneMapped={false} />
          </mesh>
          {hasBadge(entry) && (
            <ShortcutBadge
              position={[-0.24 * iconScale, -0.24 * iconScale, 0.02]}
              broken={broken}
              scale={iconScale}
            />
          )}
          <Label text={entry.name} armed={armed} y={labelY} height={0.34} opacity={opacity} />
        </Facing>
      </group>
      {hovered && !dragging && preview && (
        <PreviewCard image={preview} y={(sy * VOLUME_DIAMETER * scale) / 2 + 0.22} />
      )}
      {side === undefined && <Anchor height={height} color={colors.accent} active={dragging} />}
    </group>
  );
}

const PREVIEW_WIDTH = 1.5;

/** Aperçu de la page au survol d'un lien, face à la caméra et devant tout le reste. */
function PreviewCard({ image, y }: { image: string; y: number }) {
  useTextureUpdates();
  const photo = photoTexture(image);
  const height = Math.min(PREVIEW_WIDTH * 1.25, PREVIEW_WIDTH / (photo.aspect || 1.6));
  return (
    <Billboard position={[0, y + height / 2, 0]}>
      <mesh renderOrder={20} scale={[PREVIEW_WIDTH + 0.06, height + 0.06, 1]} raycast={() => null}>
        <planeGeometry />
        <meshBasicMaterial color="#ffffff" depthTest={false} transparent opacity={0.95} toneMapped={false} />
      </mesh>
      <mesh renderOrder={21} scale={[PREVIEW_WIDTH, height, 1]} raycast={() => null}>
        <planeGeometry />
        <meshBasicMaterial map={photo.map} depthTest={false} transparent toneMapped={false} />
      </mesh>
    </Billboard>
  );
}

/** Image dans un cadre debout, tourné vers la caméra. maxSide : son plus grand côté à taille normale. */
function FramedItem({ picture, maxSide, ...props }: ItemProps & { picture: Photo; maxSide: number }) {
  const { entry, colors } = props;
  const { armed, picked, selected, held } = entry;
  const { aspect } = picture;
  const [sx, sy, sz] = entry.size;
  const width = (aspect >= 1 ? maxSide : maxSide * aspect) * sx;
  const tall = (aspect >= 1 ? maxSide / aspect : maxSide) * sy;
  const thickness = 0.04 * sz;
  const { ref, hovered, dragging, side, height, opacity, handlers } = useItem(props, thickness);
  const shape = pictureShape(entry.shape);
  const geometry = useMemo(
    () => pictureGeometries(shape, width, tall, thickness),
    [shape, width, tall, thickness],
  );
  useEffect(
    () => () => {
      geometry.picture.dispose();
      geometry.frame.dispose();
    },
    [geometry],
  );
  const frame = armed
    ? DANGER
    : selected
      ? SELECTED
      : held
        ? HELD
        : picked
          ? colors.accent
          : (entry.color ?? colors.frame);
  return (
    <group ref={ref}>
      <Facing side={side} upright>
        <group scale={hovered || dragging ? 1.08 : 1}>
          {/* Le cadre, un peu plus grand que l'image et juste derrière, reçoit seul la souris. */}
          <mesh geometry={geometry.frame} {...handlers}>
            <meshStandardMaterial
              color={frame}
              emissive={frame}
              emissiveIntensity={armed || hovered || picked || selected ? 0.6 : 0.1}
              transparent={opacity < 1}
              opacity={opacity}
              roughness={0.4}
            />
          </mesh>
          <mesh geometry={geometry.picture} raycast={() => null}>
            <meshBasicMaterial
              map={picture.map}
              color={held ? '#9a9a9a' : '#ffffff'}
              transparent={opacity < 1}
              opacity={opacity}
              toneMapped={false}
            />
          </mesh>
          {hasBadge(entry) && (
            <ShortcutBadge position={[-width / 2 + 0.1, -tall / 2 + 0.1, 0.03]} broken={false} />
          )}
        </group>
        <Label
          text={entry.name}
          armed={armed}
          y={-tall / 2 - (armed ? 0.36 : 0.26)}
          height={0.3}
          opacity={opacity}
        />
      </Facing>
      {side === undefined && <Anchor height={height} color={colors.accent} active={dragging} />}
    </group>
  );
}

function PhotoItem({ item, ...props }: ItemProps & { item: Item }) {
  useTextureUpdates();
  return <FramedItem {...props} picture={photoTexture(String(item.fields.source))} maxSide={PICTURE_WIDTH} />;
}

/** Image à dessiner sur un écran ; null tant qu'elle n'a pas chargé, si son site la refuse, ou sans image. */
function useLoadedImage(address: string | null | undefined): HTMLImageElement | null {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    setImage(null);
    if (!address) return;
    let alive = true;
    loadImage(address, (loaded) => alive && setImage(loaded));
    return () => {
      alive = false;
    };
  }, [address]);
  return image;
}

/** Au-delà, un écran ne montre plus rien : inutile de lire la suite. */
const MAX_SHOWN = 3000;

/** Contenu de l'écran d'un élément. image : celle de la fiche, réglages en cours compris. */
function useScreenContent(item: Item, image: string | undefined): ScreenContent {
  const dark = useDark();
  const { items } = useDoc();
  const { type, title, fields } = item;
  const feedUrl = type === 'feed' ? String(fields.url) : null;
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!feedUrl) return;
    void refreshFeed(feedUrl); // relu seulement s'il date de plus de 30 minutes
    return onFeedChange(redraw);
  }, [feedUrl]);
  const source = type === 'embed' ? String(fields.url || embedSource(String(fields.code ?? ''))) : '';
  const video = source ? youtubeId(source) : null;
  const thumb = useLoadedImage(video && `https://i.ytimg.com/vi/${video}/hqdefault.jpg`);
  const portrait = useLoadedImage(typeOf(type)?.portrait ? image : null);

  if (feedUrl) {
    const feed = feedOf(feedUrl);
    return {
      badge: t.scene.feedBadge,
      title,
      dark,
      ...(feed?.items.length
        ? { lines: feed.items.map((article) => article.title) }
        : { big: feed?.error ? t.scene.feedFailed : t.scene.feedLoading }),
      footer: feed?.error
        ? '⚠ ' + feed.error
        : feed
          ? t.scene.feedRead(feed.items.length, feed.at)
          : hostOf(feedUrl),
    };
  }
  if (type === 'embed') {
    return {
      badge: t.scene.embedBadge,
      title,
      dark,
      thumb,
      ...(thumb ? {} : { big: '▶  ' + (source ? hostOf(source) : t.scene.embedCode) }),
      footer: t.scene.clickToOpen,
    };
  }
  const linked = relationGroups(items, item).filter(({ label }) => label !== relationLabels.related[0]);
  return {
    badge: t.scene.badges[type] ?? '',
    title,
    dark,
    portrait,
    facts: [
      ...factsOf(item).map(({ text }) => text),
      ...linked.map((group) => `${group.label} : ${group.items.map((other) => other.title).join(', ')}`),
    ],
    blocks: toBlocks(String(fields.body ?? '').slice(0, MAX_SHOWN)),
  };
}

function ScreenItem({ item, ...props }: ItemProps & { item: Item }) {
  const content = useScreenContent(item, props.entry.image);
  const { thumb, portrait, ...text } = content;
  const key = JSON.stringify(text);
  const picture = useMemo(() => screenTexture(content), [key, thumb, portrait]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => picture.map.dispose(), [picture]);
  return <FramedItem {...props} picture={picture} maxSide={SCREEN_WIDTH} />;
}

export function ItemEntity(props: ItemProps) {
  const { item } = props.entry;
  const display = item && typeOf(item.type)?.display;
  if (item && display === 'picture') return <PhotoItem {...props} item={item} />;
  if (item && display === 'screen') return <ScreenItem {...props} item={item} />;
  return <VolumeItem {...props} />;
}
