import type { SeuilDocument } from '../../domain/document';
import { ITEM_TYPES, typeOf } from '../../domain/item-types';
import { instancesOf } from '../../domain/placements';
import { countTagged, isTagPlace, TAGS_ID } from '../../domain/tag-places';
import { fold } from '../../domain/text';
import { placePaths } from '../../domain/trail';
import { hostOf } from '../../domain/urls';
import { itemTypes, t } from '../../messages/fr';
import * as actions from '../../state/actions';
import { getView } from '../../state/document';
import { askCards, exportContacts, exportEvents } from '../../state/exchange';
import { navigationOf } from '../../state/navigation';
import { herePlace, openDialog, setMode, useUi } from '../../state/ui';
import type { IconName } from '../Icon';
import type { Entry } from './filter-entries';
import { showHelp, typeIcon } from '../menu-items';

function actionEntries(doc: SeuilDocument): Entry[] {
  const { trail } = useUi.getState();
  const hereId = herePlace();
  const { places } = getView(); // on peut être dans le lieu d'un tag
  const here = places[hereId].name;
  const parent = trail.length > 1 ? places[trail[trail.length - 2]] : null;
  const list: [label: string, icon: IconName, run: () => void, detail?: string, hint?: string][] = [
    // Avant les types : « lieu » doit proposer un lieu, puis un lieu géographique.
    [t.palette.addType(t.actions.newPlace), 'door', () => actions.addPlace(), t.actions.newPlaceHint],
    ...ITEM_TYPES.map(({ id }): (typeof list)[number] => [
      t.palette.addType(actions.typeName(id)),
      typeIcon(id),
      () => actions.addItem(id),
      itemTypes[id]?.hint,
    ]),
    [t.actions.placeSettings, 'settings', actions.editHere, t.actions.placeSettingsHint],
    navigationOf(hereId) === 'walk'
      ? [t.dial.overview, 'overview', () => actions.setNavigation('overview'), here, 'V']
      : [t.dial.walk, 'walk', () => actions.setNavigation('walk'), here, 'V'],
    [t.dial.reset, 'recenter', actions.resetPosition, t.dial.resetHint],
    ...(isTagPlace(hereId)
      ? []
      : ([[t.dial.setStart, 'pin', actions.setStartHere, t.dial.setStartHint]] as typeof list)),
    ...(actions.hasOwnStart()
      ? ([[t.dial.clearStart, 'recenter', actions.clearStart, t.dial.clearStartHint]] as typeof list)
      : []),
    [t.tags.organize, 'tag', () => actions.showThesaurus(), t.tags.organizeHint],
    [t.tags.openAll, 'door', () => actions.goTo(TAGS_ID)],
    [t.palette.tools, 'pencil', () => setMode('edit'), t.palette.toolsHint],
    ...(parent
      ? ([
          [t.actions.backTo(parent.name), 'back', actions.goBack],
          [t.actions.backHome, 'place', () => actions.goTo(doc.homeId)],
        ] as typeof list)
      : []),
    [t.dial.undo, 'undo', actions.undo, undefined, 'Ctrl+Z'],
    [t.dial.redo, 'redo', actions.redo, undefined, 'Ctrl+Maj+Z'],
    [t.actions.importBookmarks, 'star', actions.askBookmarks],
    [t.actions.importHistory, 'history', actions.askHistory, t.actions.importHistoryHint],
    [t.exchange.import, 'person', () => void askCards(), t.exchange.importHint],
    [t.exchange.exportContacts, 'person', () => void exportContacts(), '.vcf'],
    [t.exchange.exportEvents, 'calendar', () => exportEvents(), '.ics'],
    [t.actions.exportAll, 'download', actions.exportAll, t.actions.all],
    [t.actions.exportPlace, 'download', () => actions.exportPlace(hereId), here],
    [t.actions.grabPlace, 'photo', () => actions.grabPlace(hereId, false), here],
    [t.actions.grabDeep, 'photo', () => actions.grabPlace(hereId, true), here],
    [t.actions.importPlace, 'upload', () => actions.importPlaceFile(), t.actions.importPlaceHint],
    [t.actions.restore, 'upload', actions.restoreBackup, t.actions.restoreHint],
    [t.palette.shortcuts, 'keyboard', showHelp, undefined, '?'],
    [t.palette.guide, 'help', () => openDialog({ kind: 'welcome' })],
  ];
  return list.map(([label, icon, run, detail, hint], i) => ({
    id: `action-${i}`,
    section: 'actions',
    label,
    icon,
    detail,
    hint,
    text: fold(`${label} ${detail ?? ''}`),
    run,
  }));
}

/** Tous les lieux et tous les éléments. Un élément présent à plusieurs endroits n'y est qu'une fois. */
function contentEntries(doc: SeuilDocument): Entry[] {
  const homeName = doc.places[doc.homeId].name;
  const paths = new Map(placePaths(doc).map(({ id, names }) => [id, names]));
  const places = [...paths].map(([id, names]): Entry => {
    const { name } = doc.places[id];
    return {
      id: `place-${id}`,
      section: 'places',
      label: name,
      detail: names.length > 1 ? names.slice(0, -1).join(' › ') : undefined,
      icon: id === doc.homeId ? 'place' : 'door',
      text: fold(names.join(' ') || name),
      run: () => actions.goTo(id),
    };
  });
  const homes = new Map<string, string[]>();
  for (const { target, placeId, kind } of Object.values(doc.placements)) {
    if (target.kind !== 'item' || kind !== 'instance') continue;
    const where = paths.get(placeId)?.join(' › ') || homeName;
    homes.set(target.id, [...(homes.get(target.id) ?? []), where]);
  }
  // Un cube sans nom n'est qu'un décor : il n'y a rien à chercher.
  const findable = Object.values(doc.items).filter(({ type, title }) => type !== 'block' || title);
  const items = findable.map((item): Entry => {
    const searchable = (typeOf(item.type)?.fields ?? []).filter((field) => field.searchable);
    const where = homes.get(item.id) ?? [];
    const what = item.type === 'link' ? hostOf(String(item.fields.url)) : actions.typeName(item.type);
    return {
      id: `item-${item.id}`,
      section: 'items',
      label: item.title || t.common.untitled,
      detail: [what, ...where].join(' · '),
      icon: typeIcon(item.type),
      text: fold([item.title, ...searchable.map(({ key }) => item.fields[key] ?? ''), ...where].join(' ')),
      run({ newTab, reveal }) {
        const [first] = instancesOf(doc, { kind: 'item', id: item.id });
        if ((reveal || item.type === 'block') && first) actions.reveal(first);
        else actions.openItem(item, newTab);
      },
    };
  });
  return [...places, ...items];
}

/** Chaque terme ouvre son lieu. Ses synonymes et ses termes plus larges le trouvent aussi. */
function tagEntries(doc: SeuilDocument): Entry[] {
  const view = getView();
  return Object.values(doc.terms)
    .sort((a, b) => a.label.localeCompare(b.label, 'fr'))
    .map(({ id, label, synonyms, broader }) => {
      const parents = broader.map((parent) => doc.terms[parent].label);
      const count = countTagged(view, id);
      return {
        id: `tag-${id}`,
        section: 'tags',
        label,
        detail: [parents.join(', '), count ? t.common.elements(count) : ''].filter(Boolean).join(' · '),
        icon: 'tag',
        text: fold([label, ...synonyms, ...parents].join(' ')),
        run: () => actions.goToTerm(id),
      };
    });
}

export const allEntries = (doc: SeuilDocument): Entry[] => [
  ...actionEntries(doc),
  ...contentEntries(doc),
  ...tagEntries(doc),
];
