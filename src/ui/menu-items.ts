// Contenu des menus : ce qu'on peut ajouter, importer, et faire à l'endroit d'un clic droit.

import { openUrl } from '../browser/platform';
import type { Cell, Item, Placement } from '../domain/document';
import { ITEM_TYPES, typeOf } from '../domain/item-types';
import { instancesOf, isBroken, targetOf } from '../domain/placements';
import { isGenerated, isTagPlace, TAGS_ID, termOf } from '../domain/tag-places';
import { itemTypes, t } from '../messages/fr';
import * as actions from '../state/actions';
import { getDoc, getView } from '../state/document';
import { askCards, exportContacts, exportEvents } from '../state/exchange';
import { factsOf } from '../state/facts';
import { flash, herePlace, openDialog, removeFromBasket, useUi, type Target } from '../state/ui';
import type { IconName } from './Icon';

export type MenuItem =
  | 'separator'
  | {
      label: string;
      icon?: IconName;
      hint?: string;
      danger?: boolean;
      disabled?: boolean;
      /** Demande un second clic, sous ce libellé. */
      confirm?: string;
      onSelect: () => void;
    };

const TYPE_ICONS: Record<string, IconName> = {
  link: 'link',
  photo: 'photo',
  feed: 'rss',
  embed: 'embed',
  note: 'note',
  block: 'cube',
  contact: 'person',
  event: 'calendar',
  location: 'pin',
};
export const typeIcon = (type: string): IconName => TYPE_ICONS[type] ?? 'file';
export const placementIcon = ({ target }: Placement): IconName =>
  target.kind === 'place' ? 'door' : typeIcon(getDoc().items[target.id]?.type ?? '');

/** Autres endroits, et tags, proposés dans le menu d'un objet. */
const MAX_ELSEWHERE = 5;
/** Au-delà, supprimer un lieu avec son contenu demande une confirmation. */
const MAX_UNCONFIRMED = 5;

export const addItems = (): MenuItem[] => [
  ...ITEM_TYPES.map(({ id }): MenuItem => ({
    label: actions.typeName(id),
    icon: typeIcon(id),
    hint: itemTypes[id]?.hint,
    onSelect: () => actions.addItem(id),
  })),
  {
    label: t.actions.newPlace,
    icon: 'door',
    hint: t.actions.newPlaceHint,
    onSelect: () => actions.addPlace(),
  },
];

export const dataItems = (): MenuItem[] => [
  { label: t.actions.importBookmarks, icon: 'star', onSelect: actions.askBookmarks },
  {
    label: t.actions.importHistory,
    icon: 'history',
    hint: t.actions.importHistoryHint,
    onSelect: actions.askHistory,
  },
  { label: t.exchange.import, icon: 'person', hint: t.exchange.importHint, onSelect: () => void askCards() },
  'separator',
  { label: t.actions.exportAll, icon: 'download', hint: t.actions.all, onSelect: actions.exportAll },
  { label: t.actions.exportPlace, icon: 'download', onSelect: () => actions.exportPlace(herePlace()) },
  {
    label: t.actions.importPlace,
    icon: 'upload',
    hint: t.actions.importPlaceHint,
    onSelect: () => actions.importPlaceFile(),
  },
  { label: t.actions.restore, icon: 'upload', hint: t.actions.restoreHint, onSelect: actions.restoreBackup },
  'separator',
  { label: t.exchange.exportContacts, icon: 'person', hint: '.vcf', onSelect: () => void exportContacts() },
  { label: t.exchange.exportEvents, icon: 'calendar', hint: '.ics', onSelect: () => exportEvents() },
  'separator',
  {
    label: t.actions.clear,
    icon: 'trash',
    danger: true,
    confirm: t.actions.confirmClear,
    onSelect: actions.clearEverything,
  },
];

function copy(address: string) {
  navigator.clipboard.writeText(address).then(
    () => flash(t.actions.copied),
    () => flash(t.actions.copyFailed),
  );
}

const FACT_ICONS: Record<string, IconName> = { phone: 'phone', email: 'mail' };
/** Appeler, écrire, voir sur une carte : selon ce que la fiche contient. */
const factItems = (item: Item): MenuItem[] =>
  factsOf(item).flatMap(({ key, href, action, text }) =>
    href && action
      ? [{ label: action, icon: FACT_ICONS[key] ?? 'pin', hint: text, onSelect: () => openUrl(href, true) }]
      : [],
  );

/** Vers un carnet d'adresses ou un agenda. */
function exchangeItems(item: Item): MenuItem[] {
  const name = actions.slug(item.title) || item.type;
  if (item.type === 'contact')
    return [
      {
        label: t.exchange.exportOne,
        icon: 'download',
        hint: '.vcf',
        onSelect: () => void exportContacts([item], name),
      },
    ];
  if (item.type === 'event')
    return [
      {
        label: t.exchange.exportOne,
        icon: 'download',
        hint: '.ics',
        onSelect: () => exportEvents([item], name),
      },
    ];
  return [];
}

function openItems(item: Item): MenuItem[] {
  const url = item.fields.url ? String(item.fields.url) : '';
  const display = typeOf(item.type)?.display;
  if (display === 'block') return [];
  const open = () => actions.openItem(item);
  const card: MenuItem = {
    label: t.card.open,
    icon: 'note',
    hint: t.card.openHint,
    onSelect: () => actions.openCard(item.id),
  };
  if (display === 'picture') return [{ label: t.actions.enlarge, icon: 'zoom', onSelect: open }, card];
  const items: MenuItem[] = [
    { label: t.actions.open, icon: 'open', onSelect: open },
    ...factItems(item),
    ...exchangeItems(item),
  ];
  if (!url) return items;
  if (display === 'screen')
    return [...items, { label: t.actions.openAddress, icon: 'external', onSelect: () => openUrl(url, true) }];
  return [
    ...items,
    {
      label: t.actions.openTab,
      icon: 'external',
      hint: t.actions.openTabHint,
      onSelect: () => openUrl(url, true),
    },
    card,
    { label: t.actions.copyAddress, icon: 'copy', onSelect: () => copy(url) },
    { label: t.actions.grab, icon: 'photo', onSelect: () => actions.grabItem(item) },
  ];
}

/** Coller le panier : déplacer, ou poser le même objet (alias), ou un renvoi (raccourci). */
function pasteItems(placeId: string, inside: boolean, at?: Cell): MenuItem[] {
  const { basket } = useUi.getState();
  if (!basket.length) return [];
  const what = actions.describe(basket);
  if (isTagPlace(placeId)) {
    const termId = termOf(placeId);
    if (!termId) return [];
    const label = t.tags.give(getDoc().terms[termId].label, what);
    return [{ label, icon: 'tag', hint: 'Ctrl+V', onSelect: () => actions.paste(placeId) }];
  }
  return [
    {
      label: inside ? t.actions.pasteInside(what) : t.actions.paste(what),
      icon: 'paste',
      hint: 'Ctrl+V',
      onSelect: () => actions.paste(placeId, { at }),
    },
    {
      label: t.actions.alias(t.actions.of(what)),
      icon: 'alias',
      hint: t.actions.aliasHint,
      onSelect: () => actions.paste(placeId, { at, as: 'alias' }),
    },
    {
      label: t.actions.shortcut(t.actions.of(what)),
      icon: 'arrow',
      hint: t.actions.shortcutHint,
      onSelect: () => actions.paste(placeId, { at, as: 'shortcut' }),
    },
  ];
}

function whereItems(placement: Placement): MenuItem[] {
  const doc = getDoc();
  if (placement.kind === 'shortcut') {
    const original = instancesOf(doc, placement.target)[0];
    if (!original) return [];
    return [
      {
        label: t.actions.toOriginal,
        icon: 'arrow',
        hint: t.actions.toOriginalHint(doc.places[original.placeId].name),
        onSelect: () => actions.reveal(original),
      },
    ];
  }
  return actions
    .elsewhere(placement)
    .slice(0, MAX_ELSEWHERE)
    .map((other) => ({
      label: t.actions.elsewhere(doc.places[other.placeId].name),
      icon: 'alias',
      onSelect: () => actions.reveal(other),
    }));
}

/** Les tags d'un objet, chacun menant à son lieu. */
function tagItems({ target }: Placement): MenuItem[] {
  const doc = getDoc();
  const here = termOf(herePlace());
  return (targetOf(doc, target)?.tags ?? [])
    .filter((id) => id !== here)
    .slice(0, MAX_ELSEWHERE)
    .map((id) => ({
      label: t.tags.open(doc.terms[id].label),
      icon: 'tag',
      onSelect: () => actions.goToTerm(id),
    }));
}

/** Porte d'un terme : elle vient du thésaurus, et s'y modifie. */
const termItems = (placeId: string, termId: string): MenuItem[] => [
  {
    label: t.tags.open(getDoc().terms[termId].label),
    icon: 'door',
    onSelect: () => actions.enter(placeId),
  },
  ...pasteItems(placeId, true),
  'separator',
  {
    label: t.tags.edit,
    icon: 'tag',
    hint: t.tags.editHint,
    onSelect: () => actions.showThesaurus(termId),
  },
];

/** Objet montré dans le lieu d'un tag : ses actions portent sur l'original, sauf « Retirer le tag ». */
function taggedItems(shown: Placement): MenuItem[] {
  const original = actions.storedPlacement(shown.id);
  const termId = termOf(shown.placeId);
  if (!original || !termId) return [];
  const { name } = getDoc().places[original.placeId];
  return [
    ...objectItems(original).filter((item) => item === 'separator' || item.label !== t.actions.shape),
    'separator',
    { label: t.actions.elsewhere(name), icon: 'arrow', onSelect: () => actions.reveal(original) },
    {
      label: t.tags.take(getDoc().terms[termId].label),
      icon: 'close',
      hint: 'Suppr',
      onSelect: () => actions.removePlacement(shown.id),
    },
  ];
}

function removeItems(placement: Placement): MenuItem[] {
  const remove = () => actions.removePlacement(placement.id);
  if (placement.kind === 'shortcut')
    return [
      { label: t.actions.removeShortcut, icon: 'trash', hint: 'Suppr', danger: true, onSelect: remove },
    ];
  if (actions.elsewhere(placement).length)
    return [
      { label: t.actions.removeHere, icon: 'close', hint: t.actions.removeHereHint, onSelect: remove },
      {
        label: t.actions.deleteEverywhere,
        icon: 'trash',
        danger: true,
        confirm: t.common.confirmDelete,
        onSelect: () => actions.deleteEverywhere(placement),
      },
    ];
  const inside = placement.target.kind === 'place' ? actions.contentCount(placement.target.id) : 0;
  return [
    {
      label: inside ? t.actions.deleteWithContent(inside) : t.common.delete,
      icon: 'trash',
      hint: 'Suppr',
      danger: true,
      confirm: inside > MAX_UNCONFIRMED ? t.actions.confirmContent(inside) : undefined,
      onSelect: remove,
    },
  ];
}

const grabPlaceItem = (placeId: string): MenuItem => ({
  label: t.actions.grabPlace,
  icon: 'photo',
  hint: t.actions.grabPlaceHint,
  onSelect: () => actions.grabPlace(placeId, false),
});

function gateItems({ id, angle = 0, target }: Placement): MenuItem[] {
  const turn = (by: number) => () => actions.run('placement.rotate', { ids: [id], angle: angle + by });
  return [
    { label: t.actions.exportPlace, icon: 'download', onSelect: () => actions.exportPlace(target.id) },
    grabPlaceItem(target.id),
    { label: t.actions.turnLeft, icon: 'rotateLeft', hint: '45°', onSelect: turn(45) },
    { label: t.actions.turnRight, icon: 'rotateRight', hint: '45°', onSelect: turn(-45) },
  ];
}

/** Ouvrir, coller dedans, aller ailleurs, modifier, couper : ce qui vaut où que l'objet soit montré. */
function objectItems(placement: Placement): MenuItem[] {
  const doc = getDoc();
  const { id, target } = placement;
  const isGate = target.kind === 'place';
  const isCut = useUi.getState().basket.includes(id);
  return [
    ...(isGate
      ? [
          {
            label: t.actions.enter(doc.places[target.id].name),
            icon: 'door' as const,
            onSelect: () => actions.enter(target.id),
          },
          ...pasteItems(target.id, true),
        ]
      : openItems(doc.items[target.id])),
    ...whereItems(placement),
    ...tagItems(placement),
    'separator',
    {
      label: t.actions.edit,
      icon: 'pencil',
      hint: isGate ? t.actions.editGateHint : t.actions.editItemHint,
      onSelect: () => actions.edit(id),
    },
    isCut
      ? { label: t.actions.uncut, icon: 'scissors', onSelect: () => removeFromBasket([id]) }
      : { label: t.actions.cut, icon: 'scissors', hint: 'Ctrl+X', onSelect: () => actions.cut([id]) },
    { label: t.actions.shape, icon: 'resize', onSelect: () => actions.edit(id, 'shape') },
  ];
}

function placementItems(placement: Placement): MenuItem[] {
  const { target } = placement;
  const termId = termOf(target.id);
  if (termId) return termItems(target.id, termId);
  if (isGenerated(placement.id)) return taggedItems(placement);
  if (isBroken(getDoc(), placement)) return removeItems(placement);
  return [
    ...objectItems(placement),
    ...(target.kind === 'place' ? gateItems(placement) : []),
    'separator',
    ...removeItems(placement),
  ];
}

const backItem = (): MenuItem[] => {
  const { trail } = useUi.getState();
  if (trail.length < 2) return [];
  const { name } = getView().places[trail[trail.length - 2]];
  return [{ label: t.actions.backTo(name), icon: 'back', hint: t.status.escape, onSelect: actions.goBack }];
};

function floorItems(at: Cell): MenuItem[] {
  const placeId = herePlace();
  if (isTagPlace(placeId))
    return [
      ...pasteItems(placeId, false),
      'separator',
      ...addItems(),
      'separator',
      grabPlaceItem(placeId),
      {
        label: termOf(placeId) ? t.tags.edit : t.tags.organize,
        icon: 'tag',
        hint: termOf(placeId) ? t.tags.editHint : t.tags.organizeHint,
        onSelect: actions.editHere,
      },
      ...backItem(),
    ];
  return [
    ...pasteItems(placeId, false, at),
    'separator',
    ...ITEM_TYPES.map(({ id }): MenuItem => ({
      label: t.actions.addHere(itemTypes[id]?.create ?? id),
      icon: typeIcon(id),
      onSelect: () => actions.addItem(id, at),
    })),
    { label: t.actions.newPlaceHere, icon: 'door', onSelect: () => actions.addPlace(at) },
    'separator',
    { label: t.actions.importPlaceHere, icon: 'upload', onSelect: () => actions.importPlaceFile(at) },
    { label: t.actions.exportPlace, icon: 'download', onSelect: () => actions.exportPlace(placeId) },
    grabPlaceItem(placeId),
    {
      label: t.actions.placeSettings,
      icon: 'settings',
      hint: t.actions.placeSettingsHint,
      onSelect: actions.editHere,
    },
    ...(actions.hasOwnStart()
      ? [
          {
            label: t.dial.clearStart,
            icon: 'recenter',
            hint: t.dial.clearStartHint,
            onSelect: actions.clearStart,
          } satisfies MenuItem,
        ]
      : []),
    ...backItem(),
  ];
}

export function contextItems(target: Target): MenuItem[] {
  if (target.kind === 'floor') return floorItems(target.at);
  if (target.kind === 'return') {
    const placeId = herePlace();
    if (isTagPlace(placeId)) return backItem();
    const isHome = placeId === getDoc().homeId; // sa porte réservée mène aux tags
    return [
      ...(isHome
        ? [
            { label: t.tags.openAll, icon: 'door' as const, onSelect: () => actions.enter(TAGS_ID) },
            { label: t.tags.organize, icon: 'tag' as const, onSelect: () => actions.showThesaurus() },
          ]
        : backItem()),
      'separator',
      {
        label: t.actions.resetReturn,
        icon: 'place',
        onSelect: () => actions.run('place.setReturn', { id: placeId, at: null, angle: null }),
      },
    ];
  }
  const placement = getView().placements[target.id];
  return placement ? placementItems(placement) : [];
}

export const showPalette = () => openDialog({ kind: 'palette' });
export const showHelp = () => openDialog({ kind: 'help' });
