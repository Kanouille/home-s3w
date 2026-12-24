// Un lieu et tout ce qu'il contient.

import type { ThreeEvent } from '@react-three/fiber';
import { useMemo } from 'react';
import { blocksIn, positionOf, type Spot } from '../domain/blocks';
import type { Id, Placement, SeuilDocument } from '../domain/document';
import { NORMAL_SIZE } from '../domain/geometry';
import { bodiesIn, layOut, placeFloor, sizeOf, spotOf, toWorld } from '../domain/layout';
import { isBlock, placementsIn, targetName } from '../domain/placements';
import { isGenerated, isTagPlace, TAGS_ID, termOf } from '../domain/tag-places';
import { relationsOf } from '../domain/relations';
import { trailInto } from '../domain/trail';
import { itemTypes, t } from '../messages/fr';
import {
  deleteInTwoClicks,
  edit,
  openItem,
  paste,
  run,
  storedPlacement,
  toggleCut,
  typeName,
} from '../state/actions';
import { useView } from '../state/document';
import { hitsFor } from '../state/search';
import { activeTool, flash, isFiltering, placeOf, toggleSelected, useUi } from '../state/ui';
import { BlockEntity } from './Blocks';
import { Crowd, CROWD } from './Crowd';
import type { Entry, ItemEntry } from './entry';
import { Gate } from './Gate';
import { BlocksContext, FloorContext } from './gestures';
import { ItemEntity } from './Items';
import { RelationLines } from './RelationLines';
import { DarkContext, Setting, usePlaceLook } from './Setting';

/** Orientation de la porte de retour tant qu'on ne l'a pas tournée. */
const RETURN_ANGLE = Math.PI / 5;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Taille selon la fréquence de visite, relative à la page la plus visitée du lieu. */
const visitScale = (visits: number, max: number) =>
  !visits || max <= 1 ? 1 : 0.7 + 0.5 * (Math.log(1 + visits) / Math.log(1 + max));

/** Contenu direct d'un lieu : « 12 éléments · 3 lieux ». */
function contentOf(doc: SeuilDocument, placeId: Id): string {
  const inside = placementsIn(doc, placeId).filter((p) => !isBlock(doc, p)); // un décor n'est pas un contenu
  const terms = inside.filter((p) => termOf(p.target.id)).length;
  const places = inside.filter((p) => p.target.kind === 'place').length;
  return (
    [t.common.content(inside.length - places, places - terms), terms ? t.tags.count(terms) : '']
      .filter(Boolean)
      .join(' · ') || t.common.empty
  );
}

const MAX_NAMED = 3;
/** « lié à Paul, Fête et 2 autres ». */
function linksOf(doc: SeuilDocument, itemId: Id): string {
  const ids = [...new Set(relationsOf(doc.items, itemId).map((relation) => relation.itemId))];
  if (!ids.length) return '';
  const names = ids.slice(0, MAX_NAMED).map((id) => doc.items[id].title || t.common.untitled);
  return t.scene.linkedTo(names, ids.length - names.length);
}

/** Nombre d'instances de chaque objet. */
function countInstances(doc: SeuilDocument): Map<Id, number> {
  const counts = new Map<Id, number>();
  for (const { kind, target } of Object.values(doc.placements)) {
    if (kind === 'instance') counts.set(target.id, (counts.get(target.id) ?? 0) + 1);
  }
  return counts;
}

/** Ce qu'il y a à dessiner dans un lieu, réglages en cours du volet compris. */
function useEntries(trail: readonly Id[], cells: ReturnType<typeof layOut>) {
  const doc = useView();
  const query = useUi((s) => s.query);
  const basket = useUi((s) => s.basket);
  const selection = useUi((s) => s.selection);
  const armed = useUi((s) => s.armed);
  const spotlight = useUi((s) => s.spotlight);
  const openId = useUi((s) => (s.panel?.kind === 'placement' ? s.panel.id : null));
  const {
    size: draftSize,
    shape: draftShape,
    style: draftStyle,
    opacity: draftOpacity,
  } = useUi((s) => s.draft);
  const placeId = placeOf(trail);
  const instances = useMemo(() => countInstances(doc), [doc]);

  return useMemo(() => {
    const filtering = isFiltering(query);
    const { found, leads } = hitsFor(doc, query);
    // Dans un lieu qui répond lui-même à la recherche, tout reste visible.
    const showAll = !filtering || trail.slice(1).some((id) => found.has(id));
    const held = new Set(basket);
    const selected = new Set(selection);
    /** Présence enregistrée derrière celle qu'on dessine : c'est elle qu'on coupe et qu'on modifie. */
    const storedId = (id: Id) => (isGenerated(id) ? storedPlacement(id)?.id : id) ?? id;
    const tagsOf = (tags: readonly Id[] = []) => tags.map((tag) => '#' + doc.terms[tag]?.label).join(' ');
    const openTarget = openId && doc.placements[openId]?.target.id;

    const describe = (placement: Placement): Entry => {
      const { id, target, kind } = placement;
      const object = target.kind === 'item' ? doc.items[target.id] : doc.places[target.id];
      const stored = storedId(id);
      const isOpen = stored === openId;
      const style = target.id === openTarget && draftStyle ? draftStyle : object;
      const places = instances.get(target.id) ?? 0;
      return {
        placement,
        name: targetName(doc, target) ?? placement.lostName ?? t.common.untitled,
        detail: [
          !object
            ? t.scene.broken
            : isGenerated(id)
              ? ''
              : kind === 'shortcut'
                ? t.scene.shortcut
                : places > 1
                  ? t.scene.alsoIn(places)
                  : '',
          tagsOf(object?.tags),
        ]
          .filter(Boolean)
          .join(' · '),
        spot: spotOf(placement, cells.get(id) ?? [0, 0, 0]),
        size: (isOpen && draftSize) || sizeOf(doc, placement),
        shape: isOpen && draftShape !== undefined ? draftShape : placement.shape,
        color: style?.color,
        image: style?.image,
        broken: !object,
        dim: !showAll && !found.has(target.id) && !leads.has(target.id),
        held: held.has(stored),
        selected: selected.has(id),
        armed: armed === id,
        picked: isOpen || spotlight === id,
      };
    };

    const gates: Entry[] = [];
    const items: ItemEntry[] = [];
    const blocks: ItemEntry[] = [];
    for (const placement of placementsIn(doc, placeId)) {
      const entry = describe(placement);
      if (placement.target.kind === 'place') gates.push(entry);
      else {
        const item = doc.items[placement.target.id];
        if (isBlock(doc, placement)) {
          const opacity = placement.target.id === openTarget ? draftOpacity : undefined;
          blocks.push({ ...entry, name: entry.name || typeName('block'), item, scale: 1, opacity });
          continue;
        }
        const visits = Number(item?.fields.visits ?? 0);
        const what = item
          ? itemTypes[item.type]?.hover || `${item.fields.url ?? ''}${visits ? t.status.visits(visits) : ''}`
          : '';
        items.push({
          ...entry,
          item,
          scale: visits,
          detail: [what, entry.detail, item && linksOf(doc, item.id)].filter(Boolean).join(' · '),
        });
      }
    }
    const max = items.reduce((most, { scale }) => Math.max(most, scale), 0);
    for (const entry of items) entry.scale = visitScale(entry.scale, max);
    const lit = (entry: Entry) => filtering && !entry.dim;
    return { gates, items, blocks, lit };
  }, [
    doc,
    placeId,
    trail,
    cells,
    query,
    basket,
    selection,
    armed,
    spotlight,
    openId,
    draftSize,
    draftShape,
    draftStyle,
    draftOpacity,
    instances,
  ]);
}

export function PlaceScene({ trail }: { trail: Id[] }) {
  const doc = useView();
  const placeId = placeOf(trail);
  const place = doc.places[placeId];
  const tool = useUi(activeTool);
  const isEditing = useUi((s) => s.mode === 'edit');
  const query = useUi((s) => s.query);
  const draftGrid = useUi((s) => (s.draft.grid?.placeId === placeId ? s.draft.grid.grid : undefined));
  const look = usePlaceLook(trail);
  const floor = useMemo(() => placeFloor(doc, place, draftGrid), [doc, place, draftGrid]);
  const cells = useMemo(() => layOut(bodiesIn(doc, placeId), floor), [doc, placeId, floor]);
  const depth = useMemo(
    () => [...cells.values()].reduce((d, cell) => Math.max(d, -toWorld(cell)[2]), 0),
    [cells],
  );
  const solids = useMemo(() => blocksIn(doc, placeId, floor), [doc, placeId, floor]);
  const positions = useMemo(
    () => new Map([...cells].map(([id, cell]) => [id, positionOf(spotOf(doc.placements[id], cell))])),
    [doc, cells],
  );
  const { gates, items, blocks, lit } = useEntries(trail, cells);
  // L'Accueil n'a pas de retour : la porte réservée y mène aux tags.
  const isHome = trail.length === 1;
  const reservedTrail = useMemo(
    () => (trail.length === 1 ? [...trail, TAGS_ID] : trail.slice(0, -1)),
    [trail],
  );

  const reservedName = isHome ? contentOf(doc, TAGS_ID) : t.scene.return;
  const canArrange = isEditing && !isTagPlace(placeId);

  /** Clic avec un outil en main. Rend faux si aucun outil n'a pris le clic. */
  function applyTool({ placement, name, broken, spot, size }: Entry): boolean {
    const { id, target } = placement;
    switch (tool) {
      case 'edit':
      case 'resize':
        if (broken) flash(t.done.broken(name), 4000);
        else edit(id, tool === 'resize' ? 'shape' : 'main');
        return true;
      case 'cut':
        toggleCut(id);
        return true;
      case 'paste':
        if (target.kind === 'place' && !broken) paste(target.id);
        else if (isBlock(doc, placement)) {
          const [x, y, z] = spot.cell;
          paste(placeId, { at: [x, Math.min(floor.levels - 1, Math.round(y + size[1])), z] });
        } else paste(placeId, { at: spot.cell });
        return true;
      case 'delete':
        deleteInTwoClicks(id);
        return true;
      case 'zone':
        return true;
      default:
        return false;
    }
  }

  /** Ctrl + clic, ou clic avec l'outil Zone : sélectionne. */
  function select({ placement: { id, target } }: Entry, e: ThreeEvent<PointerEvent>): boolean {
    if (!e.ctrlKey && !e.metaKey && tool !== 'zone') return false;
    if (termOf(target.id)) flash(t.tags.notMovable);
    else toggleSelected(id);
    return true;
  }
  const openInTab = ({ item }: ItemEntry) => item && openItem(item, true);
  function tapItem(entry: ItemEntry, e: ThreeEvent<PointerEvent>) {
    if (select(entry, e) || applyTool(entry)) return;
    if (entry.item) openItem(entry.item);
    else flash(t.done.broken(entry.name), 4000);
  }
  function tapGate(entry: Entry, e: ThreeEvent<PointerEvent>, enter: () => void) {
    if (select(entry, e) || applyTool(entry)) return;
    if (entry.broken) flash(t.done.broken(entry.name), 4000);
    else enter();
  }
  /** Glisser un élément sélectionné emmène toute la sélection, qui garde sa disposition. */
  const move = (id: Id) => (spot: Spot) => {
    if (isGenerated(id)) return flash(t.tags.notMovable);
    const { selection } = useUi.getState();
    const ids = selection.includes(id) ? [id, ...selection.filter((other) => other !== id)] : [id];
    const { cell: at, mount } = spot;
    const hung = mount?.facing === undefined ? undefined : { offset: mount.offset, facing: mount.facing };
    run('placement.move', { ids, at, mount: hung });
  };

  const renderItem = (entry: ItemEntry) => (
    <ItemEntity
      key={entry.placement.id}
      entry={entry}
      colors={look.colors}
      onDrop={move(entry.placement.id)}
      onTap={(e) => tapItem(entry, e)}
      onMiddle={() => openInTab(entry)}
    />
  );

  return (
    <DarkContext.Provider value={look.dark}>
      <FloorContext.Provider value={floor}>
        <BlocksContext.Provider value={solids}>
          <Setting
            look={look}
            floor={floor}
            depth={depth}
            onPick={tool === 'paste' ? (at) => paste(placeId, { at }) : undefined}
          />
          {items.length > CROWD ? (
            <Crowd
              entries={items}
              colors={look.colors}
              renderNear={renderItem}
              onTap={tapItem}
              onMiddle={openInTab}
            />
          ) : (
            items.map(renderItem)
          )}
          {blocks.map((entry) => (
            <BlockEntity
              key={entry.placement.id}
              entry={entry}
              colors={look.colors}
              onDrop={(cell) => move(entry.placement.id)({ cell })}
              onTap={(e) => void (select(entry, e) || applyTool(entry))}
            />
          ))}
          <RelationLines doc={doc} placeId={placeId} cells={positions} color={look.colors.accent} />
          {gates.map((entry) => {
            const { id, target, angle, kind } = entry.placement;
            const generated = isGenerated(id);
            const subtitle = entry.broken ? t.scene.broken : contentOf(doc, target.id);
            const detail = [subtitle, entry.broken ? '' : entry.detail].filter(Boolean).join(' · ');
            return (
              <Gate
                key={id}
                entry={entry}
                subtitle={subtitle}
                detail={isEditing && !generated ? detail + t.scene.rotateHint : detail}
                target={{ kind: 'placement', id }}
                trail={entry.broken ? null : trailInto(trail, target.id)}
                isShortcut={kind === 'shortcut' && !generated}
                angle={radians(angle ?? 0)}
                hot={lit(entry)}
                onDrop={generated ? undefined : move(id)}
                onTurn={
                  isEditing && !generated
                    ? (degrees) => void run('placement.rotate', { ids: [id], angle: degrees })
                    : undefined
                }
                onTap={(e, enter) => tapGate(entry, e, enter)}
              />
            );
          })}
          <Gate
            entry={{
              name: (isHome ? '' : '↩ ') + doc.places[placeOf(reservedTrail)].name,
              spot: { cell: floor.returnCell },
              size: NORMAL_SIZE,
              dim: false,
              held: false,
              selected: false,
              armed: false,
              picked: false,
            }}
            subtitle={reservedName}
            hot={isFiltering(query) && hitsFor(doc, query).leads.has(placeOf(reservedTrail)) && isHome}
            detail={canArrange ? reservedName + t.scene.turnOrDrag : reservedName}
            target={{ kind: 'return' }}
            trail={reservedTrail}
            angle={place.returnAngle === undefined ? RETURN_ANGLE : radians(place.returnAngle)}
            onDrop={
              canArrange ? ({ cell }) => void run('place.setReturn', { id: placeId, at: cell }) : undefined
            }
            onTurn={canArrange ? (angle) => void run('place.setReturn', { id: placeId, angle }) : undefined}
            onTap={(_, enter) => enter()}
          />
        </BlocksContext.Provider>
      </FloorContext.Provider>
    </DarkContext.Provider>
  );
}
