// État de l'interface : où l'on est, ce qui est ouvert, l'outil en main. Rien de tout cela n'est enregistré.

import { create } from 'zustand';
import type { BatchItem } from '../browser/page-assets';
import type { BookmarkFolder } from '../browser/bookmarks';
import type { HistoryPage } from '../browser/history';
import type { ReadCard } from '../domain/exchange/card';
import type { Cell, Grid, Id, Look, Size } from '../domain/document';

export type Dialog =
  | { kind: 'viewer'; source: string; title: string }
  | { kind: 'card'; itemId: Id }
  /** Note qu'on écrit avant qu'elle existe : elle est créée en fermant, si elle n'est pas vide. */
  | { kind: 'new-note'; placeId: Id; at?: Cell; tags?: Id[] }
  | { kind: 'assets'; links: BatchItem[]; label: string }
  | { kind: 'cards'; cards: ReadCard[]; name: string }
  | { kind: 'bookmarks'; folders: BookmarkFolder[] }
  | { kind: 'history'; pages: HistoryPage[]; skipped: number[] }
  | { kind: 'palette' }
  | { kind: 'thesaurus'; termId?: Id }
  | { kind: 'help' }
  | { kind: 'welcome' };

/** Volet de modification. at : case visée pour ce qu'on crée ; tags : termes déjà posés. */
export type Panel =
  | { kind: 'new-item'; type: string; placeId: Id; at?: Cell; tags?: Id[] }
  | { kind: 'new-place'; parentId: Id; at?: Cell; tags?: Id[] }
  | { kind: 'placement'; id: Id }
  | { kind: 'place'; id: Id };
export type Tab = 'main' | 'look' | 'shape';

/** Ce que désigne la souris : une présence, la porte de retour (à l'Accueil : « Tags »), ou une case du sol. */
export type Target = { kind: 'placement'; id: Id } | { kind: 'return' } | { kind: 'floor'; at: Cell };

export type Mode = 'browse' | 'edit';
/** Outils du mode Modifier : un seul actif à la fois. */
export type Tool = 'edit' | 'cut' | 'resize' | 'paste' | 'zone' | 'delete';

export interface Style {
  color?: string;
  image?: string;
}

/** Réglages du volet montrés dans la scène avant d'être enregistrés. */
export interface Draft {
  size?: Size;
  shape?: string;
  /** Opacité d'un cube. */
  opacity?: number;
  style?: Style;
  grid?: { placeId: Id; grid: Grid };
  look?: { placeId: Id; look: Look };
}

export interface Toast {
  message: string;
  duration: number;
  action?: { label: string; run: () => void };
}

interface UiState {
  loaded: boolean;
  /** Lieux traversés, de l'Accueil au lieu affiché. */
  trail: Id[];
  query: string;
  dialog: Dialog | null;
  panel: Panel | null;
  tab: Tab;
  /** Le volet a des modifications non enregistrées. */
  dirty: boolean;
  /** Volet demandé pendant que le volet ouvert a des modifications : il demande d'abord quoi en faire. */
  pending: { next: Panel | null; tab: Tab } | null;
  draft: Draft;
  contextMenu: { x: number; y: number; target: Target } | null;
  toast: Toast | null;
  mode: Mode;
  tool: Tool;
  /** Présences coupées : elles restent à leur place, grisées, jusqu'au collage. */
  basket: Id[];
  /** Présences sélectionnées dans le lieu affiché. */
  selection: Id[];
  /** Présence qui attend le second clic de suppression. */
  armed: Id | null;
  /** Présence montrée du doigt un court instant (« Aller à l'original »). */
  spotlight: Id | null;
}

export const useUi = create<UiState>(() => ({
  loaded: false,
  trail: [],
  query: '',
  dialog: null,
  panel: null,
  tab: 'main',
  dirty: false,
  pending: null,
  draft: {},
  contextMenu: null,
  toast: null,
  mode: 'browse',
  tool: 'edit',
  basket: [],
  selection: [],
  armed: null,
  spotlight: null,
}));

/** Élément sous la souris : décrit en bas de l'écran, visé par Ctrl+X, Ctrl+V et Suppr. */
export const useHover = create<{ hover: { title: string; detail: string; target: Target } | null }>(() => ({
  hover: null,
}));

const { getState: ui, setState: set } = useUi;

export const placeOf = (trail: readonly Id[]) => trail[trail.length - 1];
export const herePlace = () => placeOf(ui().trail);
/** Outil actif : aucun en mode Naviguer. */
export const activeTool = (state: Pick<UiState, 'mode' | 'tool'>): Tool | null =>
  state.mode === 'edit' ? state.tool : null;
/** Outil Zone en main : la caméra est figée. */
export const isZoneActive = (state: Pick<UiState, 'mode' | 'tool'> = ui()) => activeTool(state) === 'zone';
export const isFiltering = (query: string) => query.trim() !== '';

export const flash = (message: string, duration = 2400, action?: Toast['action']) =>
  set({ toast: { message, duration, action } });

export const openDialog = (dialog: Dialog | null) => set({ dialog, contextMenu: null });

/** Ouvre le volet (null : le ferme), sauf s'il a des modifications : il demande d'abord quoi en faire. */
export function openPanel(panel: Panel | null, tab: Tab = 'main') {
  if (ui().dirty && ui().panel) set({ pending: { next: panel, tab }, contextMenu: null });
  else forcePanel(panel, tab);
}
export const forcePanel = (panel: Panel | null, tab: Tab = 'main') =>
  set({ panel, tab, dirty: false, pending: null, contextMenu: null, draft: {}, armed: null });

export const setMode = (mode: Mode) => set({ mode, tool: 'edit', armed: null });
/** Un second clic sur l'outil actif revient à « Éditer au clic ». */
export const setTool = (tool: Tool) =>
  set({ mode: 'edit', tool: ui().mode === 'edit' && ui().tool === tool ? 'edit' : tool, armed: null });

export function setBasket(basket: Id[]) {
  set({ basket, tool: !basket.length && ui().tool === 'paste' ? 'edit' : ui().tool });
}
/** Renvoie le nombre de présences réellement ajoutées. */
export function addToBasket(ids: readonly Id[]): number {
  const basket = [...new Set([...ui().basket, ...ids])];
  const added = basket.length - ui().basket.length;
  if (added) setBasket(basket);
  return added;
}
export const removeFromBasket = (ids: readonly Id[]) =>
  setBasket(ui().basket.filter((id) => !ids.includes(id)));

export const setSelection = (selection: Id[]) => set({ selection });
export const toggleSelected = (id: Id) =>
  setSelection(
    ui().selection.includes(id) ? ui().selection.filter((other) => other !== id) : [...ui().selection, id],
  );
