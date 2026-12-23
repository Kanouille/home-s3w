import { describe, expect, it } from 'vitest';
import { searchHits } from '../src/domain/search';
import { defaultTrail, placePaths, repairTrail, trailInto } from '../src/domain/trail';
import { filterEntries, type Entry } from '../src/ui/dialogs/filter-entries';
import { addNote, addPlace, newSession, value } from './helpers';

/** Accueil › A › B › C, et C présent aussi à l'Accueil. */
function nested() {
  const session = newSession();
  const { homeId } = session.document;
  const a = addPlace(session, 'A');
  const b = addPlace(session, 'B', a.placeId);
  const c = addPlace(session, 'C', b.placeId);
  value(session.execute('placement.alias', { ids: [c.placementId], placeId: homeId }));
  return { session, homeId, a, b, c };
}

describe('chemin parcouru', () => {
  it('garde le chemin suivi et revient au lieu déjà traversé', () => {
    expect(trailInto(['h', 'a'], 'b')).toEqual(['h', 'a', 'b']);
    expect(trailInto(['h', 'a', 'b'], 'a')).toEqual(['h', 'a']);
  });

  it('reste valable quand rien ne le touche, suit un lieu déplacé, recule si le lieu disparaît', () => {
    const { session, homeId, a, b } = nested();
    const trail = [homeId, a.placeId, b.placeId];
    expect(repairTrail(session.document, trail)).toBe(trail);
    value(session.execute('placement.move', { ids: [b.placementId], placeId: homeId }));
    expect(repairTrail(session.document, trail)).toEqual([homeId, b.placeId]);
    value(session.execute('object.delete', { targets: [{ kind: 'place', id: b.placeId }] }));
    expect(repairTrail(session.document, trail)).toEqual([homeId, a.placeId]);
  });

  it('un lieu présent à deux endroits n’est listé qu’une fois', () => {
    const { session, homeId, c } = nested();
    const paths = placePaths(session.document);
    expect(paths.map(({ id }) => id)).toHaveLength(4);
    expect(paths.filter(({ id }) => id === c.placeId)).toHaveLength(1);
    expect(paths[0]).toEqual({ id: homeId, names: [] });
    expect(defaultTrail(session.document, c.placeId)[0]).toBe(homeId);
  });
});

describe('recherche', () => {
  it('éclaire l’objet et toutes les portes qui y mènent', () => {
    const { session, homeId, a, b, c } = nested();
    const note = addNote(session, c.placeId, 'Été');
    const { found, leads } = searchHits(session.document, 'ete');
    expect([...found]).toEqual([note.itemId]);
    expect(leads).toEqual(new Set([homeId, a.placeId, b.placeId, c.placeId]));
  });

  it('la palette montre d’abord les titres qui commencent par le texte, et compte le reste', () => {
    const entry = (label: string): Entry => ({
      id: label,
      section: 'places',
      label,
      icon: 'door',
      text: label.toLowerCase(),
      run: () => {},
    });
    const all = [
      entry('Ma note'),
      entry('Note'),
      ...Array.from({ length: 20 }, (_, i) => entry(`x note ${i}`)),
    ];
    const { shown, hidden } = filterEntries(all, 'note');
    expect(shown[0].label).toBe('Note');
    expect(shown.at(-1)?.section).toBe('web');
    expect(hidden).toBe(all.length - (shown.length - 1));
  });
});

describe('gestes de l’interface', () => {
  it('l’Accueil accepte des éléments', () => {
    const session = newSession();
    addNote(session, session.document.homeId, 'Ici');
    expect(Object.keys(session.document.items)).toHaveLength(1);
  });

  it('un lieu importé prend la case visée', () => {
    const session = newSession();
    const source = newSession();
    addNote(source, source.document.homeId, 'Dedans');
    const { homeId } = session.document;
    const placeId = value(session.importPlace(source.document, homeId, 'Importé', [2, 0, 1]));
    const gate = Object.values(session.document.placements).find(({ target }) => target.id === placeId);
    expect(gate).toMatchObject({ placeId: homeId, cell: [2, 0, 1] });
    expect(session.document.places[placeId].name).toBe('Importé');
  });

  it('créer un lieu et le remplir ne fait qu’un pas d’annulation', () => {
    const session = newSession();
    const before = session.document;
    value(
      session.transact((run) => {
        const { placeId } = run('place.create', { parentId: before.homeId, name: 'Photos' });
        run('item.create', { placeId, items: [{ type: 'note', title: 'n', fields: {} }] });
      }),
    );
    session.undo();
    expect(session.document).toBe(before);
  });
});
