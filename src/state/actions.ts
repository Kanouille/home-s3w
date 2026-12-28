// Ce que font les menus, les raccourcis, la palette et la souris. Chaque geste passe par ici, et
// toute modification du document par une commande.

import { askSitesPermission, type BatchItem } from '../browser/page-assets';
import { countPages, readBookmarks, type BookmarkFolder } from '../browser/bookmarks';
import { readHistory } from '../browser/history';
import { askPermission, downloadJson, openUrl, pickFile } from '../browser/platform';
import type { CommandName, ParamsOf, ValueOf } from '../commands';
import type { Call, Result } from '../commands/session';
import { blocksIn, stackLevel } from '../domain/blocks';
import {
  emptyDocument,
  type Cell,
  type Id,
  type Item,
  type Navigation,
  type Placement,
  type TargetRef,
} from '../domain/document';
import { NORMAL_SIZE } from '../domain/geometry';
import { typeOf } from '../domain/item-types';
import { placeFloor } from '../domain/layout';
import {
  instancesOf,
  isBlock,
  isBroken,
  placementsIn,
  placesWithin,
  targetName,
  targetOf,
} from '../domain/placements';
import { isGenerated, isTagPlace, termOf, termPlaceId } from '../domain/tag-places';
import { fold } from '../domain/text';
import { withNarrower } from '../domain/thesaurus';
import { defaultTrail, repairTrail, trailInto } from '../domain/trail';
import { itemTypes, refusals, t } from '../messages/fr';
import { putAssets } from '../storage/asset-storage';
import { createBackup, readBackup, type Backup } from '../storage/backup';
import { getDoc, getView, session } from './document';
import { navigationOf, rememberNavigation, sceneCamera } from './navigation';
import { createTags, saveTags, type Execute, type TagRef } from './tags';
import {
  addToBasket,
  flash,
  forcePanel,
  herePlace,
  openDialog,
  openPanel,
  removeFromBasket,
  setBasket,
  setSelection,
  useHover,
  useUi,
  type Tab,
  type Target,
} from './ui';

const ui = useUi.getState;

// ---------- Commandes ----------

function report<V>(result: Result<V>): V | undefined {
  if (result.ok) return result.value;
  flash(refusals[result.code], 4000);
  return undefined;
}

/** Exécute une commande ; un refus s'affiche, et rend undefined. */
export const run = <N extends CommandName>(name: N, params: ParamsOf<N>): ValueOf<N> | undefined =>
  report(session.execute(name, params));

/** Plusieurs commandes en un seul pas d'annulation, toutes ou aucune. */
export const runAll = (calls: Call[]): boolean =>
  !calls.length || report(session.executeAll(calls)) !== undefined;

/** Comme runAll, quand une commande a besoin du résultat d'une autre. */
export const transact = <V>(work: Parameters<typeof session.transact<V>>[0]): V | undefined =>
  report(session.transact(work));

/**
 * Enregistre une fiche : ses commandes, puis les tags de l'objet, en un seul pas d'annulation. calls :
 * les commandes, ou de quoi les préparer quand elles dépendent d'autres.
 */
export const saveObject = (
  calls: Call[] | ((execute: Execute) => Call[]),
  target: TargetRef,
  before: Id[],
  tags: TagRef[],
): boolean =>
  transact((execute) => {
    for (const { name, params } of typeof calls === 'function' ? calls(execute) : calls)
      execute(name as CommandName, params as never);
    saveTags(execute, [target], before, tags);
    return true;
  }) ?? false;

/** Un appel de commande, vérifié à la compilation. */
export const call = <N extends CommandName>(name: N, params: ParamsOf<N>): Call => ({ name, params });

export function undo() {
  flash(session.undo() ? t.done.undone : t.done.nothingToUndo);
}
export function redo() {
  flash(session.redo() ? t.done.redone : t.done.nothingToRedo);
}

/** Après un changement du document : écarte ce qui désigne un objet disparu. */
export function followDocument() {
  const doc = getDoc();
  const view = getView();
  const { trail, basket, selection, armed, panel, dialog } = ui();
  const alive = (id: Id) => !!doc.placements[id];
  const shown = (id: Id) => !!view.placements[id];
  useUi.setState({ trail: repairTrail(view, trail), armed: armed && shown(armed) ? armed : null });
  if (!selection.every(shown)) setSelection(selection.filter(shown));
  if (!basket.every(alive)) setBasket(basket.filter(alive));
  const lost =
    (panel?.kind === 'placement' && !alive(panel.id)) ||
    (panel?.kind === 'place' && !doc.places[panel.id]) ||
    (panel?.kind === 'new-item' && !doc.places[panel.placeId]) ||
    (panel?.kind === 'new-place' && !doc.places[panel.parentId]);
  if (lost) forcePanel(null);
  if (dialog?.kind === 'card' && !doc.items[dialog.itemId]) openDialog(null);
  const target = useHover.getState().hover?.target;
  if (target?.kind === 'placement' && !shown(target.id)) useHover.setState({ hover: null });
}

// ---------- Se déplacer ----------

export function follow(trail: Id[]) {
  if (!trail.every((id) => getView().places[id])) return;
  useUi.setState({ trail, armed: null, contextMenu: null, selection: [] });
  useHover.setState({ hover: null });
  // Un volet qui a des modifications reste ouvert : elles s'appliquent toujours à son objet.
  if (!ui().dirty) forcePanel(null);
}
export const enter = (placeId: Id) => follow(trailInto(ui().trail, placeId));
export const goTo = (placeId: Id) => follow(defaultTrail(getView(), placeId));
export const goToTerm = (termId: Id) => goTo(termPlaceId(termId));
export const goBack = () => ui().trail.length > 1 && follow(ui().trail.slice(0, -1));

let spotlightTimer: ReturnType<typeof setTimeout> | undefined;
/** Va dans le lieu d'une présence et la montre un instant. */
export function reveal(placement: Placement) {
  if (placement.placeId !== herePlace()) goTo(placement.placeId);
  clearTimeout(spotlightTimer);
  useUi.setState({ spotlight: placement.id });
  spotlightTimer = setTimeout(() => useUi.setState({ spotlight: null }), 3000);
}

/**
 * Lieu où ranger ce qu'on ajoute « ici ». Un lieu de tag ne contient rien en propre : c'est alors le lieu
 * d'où l'on y est venu.
 */
export const storePlace = (): Id =>
  [...ui().trail].reverse().find((id) => !isTagPlace(id)) ?? getDoc().homeId;
/** Terme du lieu affiché, si c'est celui d'un tag. */
const hereTerm = (): Id | null => termOf(herePlace());

/** Case du sol que regarde la caméra, ou sous la souris ; fournies par la scène. */
export const sceneCells: { aimed: () => Cell | undefined; hovered: () => Cell | undefined } = {
  aimed: () => undefined,
  hovered: () => undefined,
};

/** Vue d'ensemble, ou à pied. Un lieu de tag n'est pas dans le document : la page s'en souvient. */
export function setNavigation(navigation: Navigation) {
  const id = herePlace();
  if (navigation === navigationOf(id)) return;
  // À l'ouverture, la recherche a le focus : les lettres qui font marcher y seraient écrites.
  if (navigation === 'walk' && document.activeElement instanceof HTMLElement) document.activeElement.blur();
  if (isTagPlace(id)) rememberNavigation(id, navigation);
  else run('place.setNavigation', { id, navigation });
}
export const toggleNavigation = () =>
  setNavigation(navigationOf(herePlace()) === 'walk' ? 'overview' : 'walk');

export const resetPosition = () => sceneCamera.reset();
/** La position actuelle devient celle de départ, pour la navigation en cours. */
export function setStartHere() {
  const id = herePlace();
  const pose = sceneCamera.pose();
  if (!pose || isTagPlace(id)) return;
  if (runAll([call('place.setStart', { id, navigation: navigationOf(id), pose })]))
    flash(t.done.startSet + t.common.undoHint);
}
/** Le lieu a-t-il une position de départ choisie, pour la navigation en cours ? */
export const hasOwnStart = () => !!getView().places[herePlace()].starts?.[navigationOf(herePlace())];
export function clearStart() {
  const id = herePlace();
  run('place.setStart', { id, navigation: navigationOf(id), pose: null });
  resetPosition();
}

// ---------- Ouvrir ----------

/** Fenêtre d'un élément : ses informations, ses relations et ses notes. */
export const openCard = (itemId: Id) => openDialog({ kind: 'card', itemId });

/** Ce que fait un clic : ouvrir la page d'un lien, agrandir une photo, sinon ouvrir la fiche. */
export function openItem(item: Item, newTab = false) {
  const { type, title, fields } = item;
  if (type === 'photo') openDialog({ kind: 'viewer', source: String(fields.source), title });
  else if (typeOf(type)?.display === 'screen') openCard(item.id);
  else if (fields.url) openUrl(String(fields.url), newTab);
}

export const nameOf = (placement: Placement) =>
  targetName(getView(), placement.target) ||
  placement.lostName ||
  (isBlock(getView(), placement) ? typeName('block') : t.common.untitled);
export const placementNamed = (id: Id) => {
  const placement = getView().placements[id];
  return placement ? nameOf(placement) : '';
};

/** Présence enregistrée que montre une présence d'un lieu de tag ; undefined pour la porte d'un terme. */
export function storedPlacement(id: Id): Placement | undefined {
  if (!isGenerated(id)) return getDoc().placements[id];
  const generated = getView().placements[id];
  return generated && instancesOf(getDoc(), generated.target)[0];
}
export const storedIds = (ids: readonly Id[]): Id[] => [
  ...new Set(ids.flatMap((id) => storedPlacement(id)?.id ?? [])),
];

export const showThesaurus = (termId?: Id) => openDialog({ kind: 'thesaurus', termId });

/** Ouvre la fiche d'une présence ; celle d'un terme est dans le thésaurus. */
export function edit(id: Id, tab?: Tab) {
  const stored = storedPlacement(id);
  if (stored) return openPanel({ kind: 'placement', id: stored.id }, tab);
  const target = getView().placements[id]?.target;
  if (target) showThesaurus(termOf(target.id) ?? undefined);
}
/** Réglages du lieu affiché. */
export function editHere() {
  const here = herePlace();
  if (isTagPlace(here)) showThesaurus(hereTerm() ?? undefined);
  else openPanel({ kind: 'place', id: here }, 'look');
}

// ---------- Ajouter ----------

/** Ajouté depuis le lieu d'un tag, un objet en reçoit le terme. */
function whereToAdd(at: Cell | undefined) {
  const termId = hereTerm();
  return { at: isTagPlace(herePlace()) ? undefined : at, tags: termId ? [termId] : undefined };
}
/** Un nouveau cube se pose sur ceux qui occupent déjà l'endroit visé, au lieu de s'y confondre. */
function onStack([x, , z]: Cell): Cell {
  const doc = getView();
  const placeId = herePlace();
  const floor = placeFloor(doc, doc.places[placeId]);
  const level = stackLevel(blocksIn(doc, placeId, floor), [x, 0, z], NORMAL_SIZE);
  return [x, level + 1 <= floor.levels ? level : 0, z];
}
export function addItem(type: string, at = sceneCells.aimed()) {
  const where = { placeId: storePlace(), ...whereToAdd(type === 'block' && at ? onStack(at) : at) };
  // Une note s'écrit d'abord ; son volet vient ensuite, au besoin.
  if (type === 'note') openDialog({ kind: 'new-note', ...where });
  else openPanel({ kind: 'new-item', type, ...where });
}
export const addPlace = (at = sceneCells.aimed()) =>
  openPanel({ kind: 'new-place', parentId: storePlace(), ...whereToAdd(at) });

// ---------- Couper, coller ----------

export function cut(shown: readonly Id[]) {
  const ids = storedIds(shown);
  if (!ids.length) return flash(t.tags.notMovable);
  const added = addToBasket(ids);
  flash(added ? t.done.cut(added, placementNamed(ids[0])) : t.done.alreadyCut(ui().basket.length));
}

/** Outil Couper : un second clic reprend l'élément. */
export function toggleCut(id: Id) {
  const stored = storedPlacement(id);
  if (!stored) flash(t.tags.notMovable);
  else if (!addToBasket([stored.id])) removeFromBasket([stored.id]);
}

/** « « Musique » » ou « 3 éléments ». */
export const describe = (ids: readonly Id[]) =>
  ids.length === 1 ? t.actions.quoted(placementNamed(ids[0])) : t.common.elements(ids.length);

export type PoseAs = 'move' | 'alias' | 'shortcut';
interface PoseOptions {
  at?: Cell;
  as?: PoseAs;
  /** Envoi vers un lieu où l'on n'est pas : le message propose d'y aller. */
  sending?: boolean;
}

/**
 * Pose des présences dans un lieu ; faux si c'est refusé. Un alias ou un raccourci laisse l'original où il
 * est. Poser dans le lieu d'un tag, c'est donner ce tag : les objets ne bougent pas.
 */
export function pose(ids: Id[], placeId: Id, { at, as = 'move', sending }: PoseOptions = {}): boolean {
  if (isTagPlace(placeId)) {
    const termId = termOf(placeId);
    if (!termId) flash(t.tags.pickTerm, 4000);
    return !!termId && tagObjects(targetsOf(ids), [termId]);
  }
  if (run(`placement.${as}`, { ids, placeId, at }) === undefined) return false;
  const message =
    as === 'alias'
      ? t.done.aliased
      : as === 'shortcut'
        ? t.done.linked
        : sending
          ? t.done.sent
          : t.done.moved;
  flash(
    message(ids.length, getDoc().places[placeId].name) + t.common.undoHint,
    sending ? 6000 : 4000,
    sending ? { label: t.done.goThere, run: () => goTo(placeId) } : undefined,
  );
  return true;
}

/** Pose le panier, ou seulement ces présences du panier, qui en sortent. */
export function paste(placeId: Id, { only, ...options }: PoseOptions & { only?: readonly Id[] } = {}) {
  const ids = ui().basket.filter((id) => !only || only.includes(id));
  if (!ids.length) flash(t.done.nothingToPaste);
  else if (pose(ids, placeId, options)) removeFromBasket(ids);
}

// ---------- Tags ----------

/** Objets de ces présences, chacun une fois ; ni raccourcis rompus, ni termes. */
export function targetsOf(ids: readonly Id[]): TargetRef[] {
  const doc = getDoc();
  const targets = ids.flatMap((id) => getView().placements[id]?.target ?? []);
  const alive = targets.filter(({ kind, id }) => (kind === 'item' ? doc.items[id] : doc.places[id]));
  return [...new Map(alive.map((target) => [target.id, target])).values()];
}

export function tagObjects(targets: TargetRef[], refs: TagRef[]): boolean {
  if (!targets.length) return false;
  const added = transact((execute) => {
    const add = createTags(execute, refs);
    execute('object.tag', { targets, add });
    return add;
  });
  if (!added) return false;
  const label = added.map((id) => getDoc().terms[id].label).join(', ');
  flash(t.tags.tagged(targets.length, label) + t.common.undoHint, 4000);
  return true;
}

/** Retire un terme à des objets. Depuis son lieu, les termes plus précis partent avec lui. */
export function untagObjects(targets: TargetRef[], termId: Id, withPrecise = false) {
  if (!targets.length) return;
  const doc = getDoc();
  const carried = new Set(targets.flatMap((target) => targetOf(doc, target)?.tags ?? []));
  const covered = withPrecise ? [...withNarrower(doc.terms, termId)] : [termId];
  const remove = covered.filter((id) => carried.has(id));
  if (!remove.length) return;
  if (!runAll([call('object.tag', { targets, remove })])) return;
  flash(
    t.tags.untagged(targets.length, remove.map((id) => doc.terms[id].label).join(', ')) + t.common.undoHint,
    4000,
  );
}

// ---------- Sélection ----------

/** Un objet se sélectionne ; la porte d'un terme, non. Un cube, seulement en mode Modifier. */
export const isSelectable = (id: Id) => {
  const placement = getView().placements[id];
  if (!placement || termOf(placement.target.id)) return false;
  return ui().mode === 'edit' || !isBlock(getView(), placement);
};
export const selectAll = () =>
  setSelection(placementsIn(getView(), herePlace()).flatMap(({ id }) => (isSelectable(id) ? [id] : [])));

export function sendSelection(placeId: Id, as: PoseAs) {
  if (pose(storedIds(ui().selection), placeId, { as, sending: true })) setSelection([]);
}
export function cutSelection() {
  cut(ui().selection);
  setSelection([]);
}
/** Retire du lieu ce qui est sélectionné ; dans le lieu d'un tag, retire le tag. */
export function removeSelection() {
  const { selection } = ui();
  const termId = hereTerm();
  if (termId) untagObjects(targetsOf(selection), termId, true);
  else {
    const removal = run('placement.remove', { ids: selection });
    if (!removal) return;
    flash(t.done.removedMany(selection.length) + t.common.undoHint, 5000);
  }
  setSelection([]);
}
/** Nombre d'objets que contiennent les lieux sélectionnés, et qui partiraient avec eux. */
export const selectionContent = (selection: readonly Id[]): number =>
  selection.reduce((sum, id) => {
    const placement = getDoc().placements[id];
    if (placement?.target.kind !== 'place' || placement.kind !== 'instance') return sum;
    return elsewhere(placement).length ? sum : sum + contentCount(placement.target.id);
  }, 0);

// ---------- Supprimer ----------

/** Nombre d'objets qui disparaîtraient avec un lieu (ceux présents ailleurs restent). */
export function contentCount(placeId: Id): number {
  const doc = getDoc();
  return [...placesWithin(doc, placeId)].reduce((sum, id) => sum + placementsIn(doc, id).length, 0);
}

/** Retire une présence : l'objet disparaît avec sa dernière instance. */
export function removePlacement(id: Id) {
  if (isGenerated(id)) {
    const { target, placeId } = getView().placements[id];
    const termId = termOf(placeId);
    if (termOf(target.id) || !termId) return flash(t.tags.inThesaurus, 4000);
    return untagObjects([target], termId, true);
  }
  const placement = getDoc().placements[id];
  if (!placement) return;
  const name = nameOf(placement);
  const removal = run('placement.remove', { ids: [id] });
  if (!removal) return;
  const gone = removal.items + removal.places;
  flash((gone ? t.done.deleted(name, gone - 1) : t.done.removed(name)) + t.common.undoHint, 5000);
}

export function deleteEverywhere(placement: Placement) {
  const name = nameOf(placement);
  const removal = run('object.delete', { targets: [placement.target] });
  if (removal) flash(t.done.deleted(name, removal.items + removal.places - 1) + t.common.undoHint, 5000);
}

let armTimer: ReturnType<typeof setTimeout> | undefined;
/** Outil Supprimer : le premier clic désigne, le second supprime. */
export function deleteInTwoClicks(id: Id) {
  clearTimeout(armTimer);
  if (ui().armed === id) return removePlacement(id);
  useUi.setState({ armed: id });
  flash(t.done.armed(placementNamed(id)), 4000);
  armTimer = setTimeout(() => ui().armed === id && useUi.setState({ armed: null }), 4000);
}

export function clearEverything() {
  session.replace(emptyDocument(), 'clear');
  flash(t.done.cleared + t.common.undoHint, 5000);
}

// ---------- Raccourcis clavier sur l'élément survolé ----------

const hovered = (): Target | undefined => useHover.getState().hover?.target;

export function cutHovered() {
  if (ui().selection.length) return cutSelection();
  const target = hovered();
  if (target?.kind === 'placement') cut([target.id]);
  else flash(t.done.nothingToCut);
}
export function pasteHovered() {
  const target = hovered();
  const placement = target?.kind === 'placement' ? getView().placements[target.id] : undefined;
  if (placement?.target.kind === 'place' && !isBroken(getView(), placement)) paste(placement.target.id);
  else paste(herePlace(), { at: sceneCells.hovered() ?? sceneCells.aimed() });
}
export function removeHovered() {
  const target = hovered();
  if (ui().selection.length) {
    // Un lieu rempli demande confirmation : elle est sur la barre de sélection.
    if (selectionContent(ui().selection)) flash(t.selection.useBar, 4000);
    else removeSelection();
  } else if (target?.kind === 'placement') removePlacement(target.id);
}

// ---------- Icônes et aperçus ----------

const webLink = (item: Item | undefined): BatchItem[] =>
  item?.type === 'link' && /^https?:/.test(String(item.fields.url))
    ? [{ id: item.id, url: String(item.fields.url), title: item.title }]
    : [];

function grab(links: BatchItem[], label: string) {
  if (!links.length) return flash(t.actions.noLinks);
  // La permission se demande dans le geste du clic : avant toute attente.
  void askSitesPermission().then((granted) =>
    granted ? openDialog({ kind: 'assets', links, label }) : flash(t.actions.sitesRefused, 4000),
  );
}
export const grabItem = (item: Item) => grab(webLink(item), t.actions.quoted(item.title));

export function grabPlace(placeId: Id, deep: boolean) {
  const doc = getView();
  const places = deep ? [...placesWithin(doc, placeId)] : [placeId];
  const items = new Set(
    places
      .flatMap((id) => placementsIn(doc, id))
      .flatMap(({ target }) => (target.kind === 'item' ? [target.id] : [])),
  );
  grab(
    [...items].flatMap((id) => webLink(doc.items[id])),
    t.actions.grabLabel(doc.places[placeId].name, deep),
  );
}

// ---------- Fichiers ----------

export const slug = (text: string) =>
  fold(text)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);

export async function exportAll() {
  downloadJson(await createBackup(getDoc()), 'home-s3w');
}
export async function exportPlace(placeId: Id) {
  if (isTagPlace(placeId)) return flash(t.tags.notExportable, 4000);
  const { name } = getDoc().places[placeId];
  downloadJson(await createBackup(getDoc(), placeId), `home-s3w-${slug(name) || 'lieu'}`);
  flash(t.done.exported(name));
}

async function pickBackup(): Promise<{ backup: Backup; file: File } | null> {
  const file = await pickFile('application/json,.json');
  try {
    const backup = readBackup(await file.text());
    // Les images d'abord : le document ne doit pas viser une image absente.
    await putAssets(backup.assets);
    return { backup, file };
  } catch (error) {
    console.error('[Home S3W] sauvegarde', error);
    flash(t.done.invalidFile, 4000);
    return null;
  }
}

/** Un second « Musique » dans le même lieu devient « Musique (2) ». */
function freeName(name: string, parentId: Id): string {
  const doc = getDoc();
  const taken = new Set(placementsIn(doc, parentId).map((p) => targetName(doc, p.target)));
  let free = name;
  for (let n = 2; taken.has(free); n++) free = `${name} (${n})`;
  return free;
}

function graftBackup({ document, scope }: Backup, file: File, at?: Cell) {
  const parentId = storePlace();
  const source =
    scope === 'place' ? document.places[document.homeId].name : t.done.backupOf(new Date(file.lastModified));
  const name = freeName(source, parentId);
  if (report(session.importPlace(document, parentId, name, at)) === undefined) return;
  flash(t.done.imported(name, getDoc().places[parentId].name) + t.common.undoHint, 5000);
}

/** Ajoute le contenu d'un fichier comme nouveau lieu, sans rien remplacer. */
export async function importPlaceFile(at = sceneCells.aimed()) {
  const picked = await pickBackup();
  if (picked) graftBackup(picked.backup, picked.file, at);
}

/** Remplace tout par une sauvegarde. L'export d'un seul lieu, lui, s'ajoute sans rien remplacer. */
export async function restoreBackup() {
  const picked = await pickBackup();
  if (!picked) return;
  if (picked.backup.scope === 'place') return graftBackup(picked.backup, picked.file, sceneCells.aimed());
  session.replace(picked.backup.document, 'restore');
  flash(t.done.restored + t.common.undoHint, 5000);
}

// ---------- Favoris et historique ----------

export async function askBookmarks() {
  const permission = await askPermission('bookmarks');
  if (permission !== 'granted') return flash(t.permission[permission], 7000);
  const folders = await readBookmarks();
  if (folders.length) openDialog({ kind: 'bookmarks', folders });
  else flash(t.permission.noBookmarks, 5000);
}
export async function askHistory() {
  const permission = await askPermission('history');
  if (permission !== 'granted') return flash(t.permission[permission], 7000);
  const { pages, skipped } = await readHistory();
  if (pages.length) openDialog({ kind: 'history', pages, skipped });
  else flash(t.permission.noHistory, 5000);
}

/** Un dossier coché dont le parent l'est aussi n'est importé qu'une fois, dans son parent. */
export function importBookmarks(folders: BookmarkFolder[]): boolean {
  const roots = folders.filter((f) => !folders.some((o) => o !== f && f.path.startsWith(o.path + ' › ')));
  const strip = ({
    name,
    pages,
    folders: inner,
  }: Omit<BookmarkFolder, 'path'>): Omit<BookmarkFolder, 'path'> => ({
    name,
    pages,
    folders: inner.map(strip),
  });
  if (!roots.some(countPages)) return false;
  const done = run('import.folders', { parentId: storePlace(), folders: roots.map(strip) });
  if (done) flash(t.done.added(done.added) + t.common.undoHint, 5000);
  return !!done;
}

// ---------- Présences d'un même objet ----------

/** Autres endroits où se trouve l'objet d'une présence, raccourcis exclus. */
export const elsewhere = (placement: Placement): Placement[] =>
  instancesOf(getDoc(), placement.target).filter(({ id }) => id !== placement.id);

export const typeName = (type: string) => itemTypes[type]?.name ?? type;
