import { describe, expect, it } from 'vitest';
import { commands, describeCommands } from '../src/commands';
import { search } from '../src/domain/search';
import { isBroken } from '../src/domain/placements';
import { addNote, addPlace, newSession, value } from './helpers';

describe('alias et raccourcis', () => {
  it('un alias partage le contenu, pas la taille', () => {
    const session = newSession();
    const a = addPlace(session, 'A').placeId;
    const b = addPlace(session, 'B').placeId;
    const note = addNote(session, a, 'Idée');
    const [alias] = value(
      session.execute('placement.alias', { ids: [note.placementId], placeId: b }),
    ).placementIds;
    value(session.execute('placement.resize', { ids: [alias], size: [2, 2, 2] }));
    value(session.execute('item.update', { items: [{ id: note.itemId, title: 'Idée revue' }] }));
    const { placements, items } = session.document;
    expect(items[placements[alias].target.id].title).toBe('Idée revue');
    expect(placements[alias].size).toEqual([2, 2, 2]);
    expect(placements[note.placementId].size).toBeUndefined();
  });

  it('un objet vit tant qu’il lui reste une instance, un raccourci ne le retient pas', () => {
    const session = newSession();
    const a = addPlace(session, 'A').placeId;
    const b = addPlace(session, 'B').placeId;
    const note = addNote(session, a, 'Idée');
    const [alias] = value(
      session.execute('placement.alias', { ids: [note.placementId], placeId: b }),
    ).placementIds;
    const [shortcut] = value(
      session.execute('placement.shortcut', { ids: [note.placementId], placeId: b }),
    ).placementIds;
    value(session.execute('placement.remove', { ids: [note.placementId] }));
    expect(session.document.items[note.itemId]).toBeDefined();
    value(session.execute('placement.remove', { ids: [alias] }));
    expect(session.document.items[note.itemId]).toBeUndefined();
    expect(isBroken(session.document, session.document.placements[shortcut])).toBe(true);
    expect(session.document.placements[shortcut].lostName).toBe('Idée');
  });

  it('un lieu ne se contient jamais, mais un raccourci peut y ramener', () => {
    const session = newSession();
    const a = addPlace(session, 'A');
    const b = addPlace(session, 'B', a.placeId);
    const c = addPlace(session, 'C', b.placeId);
    const loop = { ids: [a.placementId], placeId: c.placeId };
    expect(session.execute('placement.alias', loop)).toMatchObject({
      ok: false,
      code: 'place-inside-itself',
    });
    expect(session.execute('placement.move', loop)).toMatchObject({ ok: false, code: 'place-inside-itself' });
    expect(session.execute('placement.shortcut', loop).ok).toBe(true);
  });

  it('supprimer un lieu épargne ce qui est aussi ailleurs', () => {
    const session = newSession();
    const a = addPlace(session, 'A');
    const b = addPlace(session, 'B').placeId;
    const inner = addPlace(session, 'Intérieur', a.placeId);
    const shared = addNote(session, inner.placeId, 'Partagée');
    const lost = addNote(session, inner.placeId, 'Perdue');
    value(session.execute('placement.alias', { ids: [shared.placementId], placeId: b }));
    value(session.execute('placement.remove', { ids: [a.placementId] }));
    expect(session.document.items[shared.itemId]).toBeDefined();
    expect(session.document.items[lost.itemId]).toBeUndefined();
    expect(session.document.places[inner.placeId]).toBeUndefined();
  });
});

describe('plusieurs éléments à la fois', () => {
  it('garde la disposition d’un groupe déplacé', () => {
    const session = newSession();
    const a = addPlace(session, 'A').placeId;
    const b = addPlace(session, 'B').placeId;
    const one = addNote(session, a, '1', [0, 0, 0]).placementId;
    const two = addNote(session, a, '2', [2, 0, 1]).placementId;
    value(session.execute('placement.move', { ids: [one, two], placeId: b, at: [-1, 0, 0] }));
    expect(session.document.placements[one].cell).toEqual([-1, 0, 0]);
    expect(session.document.placements[two].cell).toEqual([1, 0, 1]);
  });

  it('déplacer un élément ne bouge pas les autres', () => {
    const session = newSession();
    const a = addPlace(session, 'A').placeId;
    const ids = ['1', '2', '3'].map((t) => addNote(session, a, t).placementId);
    value(session.execute('placement.move', { ids: [ids[0]], at: [3, 0, -2] }));
    const cells = ids.map((id) => session.document.placements[id].cell);
    expect(cells).toEqual([
      [3, 0, -2],
      [-1, 0, 2],
      [1, 0, 2],
    ]);
  });

  it('un lieu plein s’agrandit, sauf dimensions choisies', () => {
    const session = newSession();
    const a = addPlace(session, 'A').placeId;
    const items = Array.from({ length: 300 }, (_, i) => ({ type: 'note', title: `${i}`, fields: {} }));
    value(session.execute('item.create', { placeId: a, items }));
    expect(session.document.places[a].grid.depth).toBeGreaterThan(9);
    value(session.execute('place.setGrid', { id: a, grid: { width: 5, depth: 5 } }));
    expect(session.document.places[a].grid).toMatchObject({ width: 5, depth: 5 });
  });
});

describe('refus et annulation', () => {
  it('une transaction refusée ne laisse aucune trace', () => {
    const session = newSession();
    const before = session.document;
    const parentId = before.homeId;
    const result = session.executeAll(
      [
        { name: 'place.create', params: { parentId, name: 'A' } },
        { name: 'item.create', params: { placeId: parentId, items: [{ type: 'link', fields: {} }] } },
      ],
      'agent',
    );
    expect(result).toMatchObject({ ok: false, code: 'field-missing' });
    expect(session.document).toBe(before);
    expect(session.undo()).toBeNull();
  });

  it('annule une transaction d’un coup et dit qui l’a faite', () => {
    const session = newSession();
    const before = session.document;
    const parentId = before.homeId;
    value(
      session.executeAll(
        ['A', 'B'].map((name) => ({ name: 'place.create', params: { parentId, name } })),
        'agent',
      ),
    );
    const after = session.document;
    expect(session.undo()).toMatchObject({ author: 'agent', labels: ['place.create', 'place.create'] });
    expect(session.document).toBe(before);
    session.redo();
    expect(session.document).toBe(after);
  });

  it('refuse les appels mal formés', () => {
    const session = newSession();
    const call = (name: string, params: unknown) => session.executeAll([{ name, params }], 'agent');
    expect(call('toString', {})).toMatchObject({ code: 'unknown-command' });
    expect(call('place.create', { parentId: session.document.homeId })).toMatchObject({
      code: 'invalid-params',
    });
    expect(call('place.rename', { id: '__proto__', name: 'x' })).toMatchObject({ code: 'invalid-params' });
    expect(call('placement.remove', { ids: ['absent'] })).toMatchObject({ code: 'not-found' });
    const a = addPlace(session, 'A').placeId;
    const link = (fields: object) => call('item.create', { placeId: a, items: [{ type: 'link', fields }] });
    expect(link({})).toMatchObject({ code: 'field-missing', subject: 'url' });
    expect(link({ url: 'javascript:alert(1)' })).toMatchObject({ code: 'field-invalid', subject: 'url' });
    expect(link({ url: 'exemple.fr', intrus: 1 })).toMatchObject({
      code: 'field-invalid',
      subject: 'intrus',
    });
  });

  it('chaque commande se décrit à un agent', () => {
    const described = describeCommands();
    expect(described).toHaveLength(Object.keys(commands).length);
    for (const { description, parameters } of described) {
      expect(description).not.toBe('');
      expect(parameters.type).toBe('object');
      expect(() => JSON.stringify(parameters)).not.toThrow();
    }
  });
});

describe('thésaurus', () => {
  const term = (session: ReturnType<typeof newSession>, label: string, rest = {}) =>
    value(session.execute('term.create', { label, ...rest })).termId;

  it('trouve par terme plus large et par synonyme', () => {
    const session = newSession();
    const music = term(session, 'Musique');
    const jazz = term(session, 'Jazz', { broader: [music], synonyms: ['Swing'] });
    const a = addPlace(session, 'A').placeId;
    const note = addNote(session, a, 'Concert');
    value(
      session.execute('object.tag', {
        targets: [
          { kind: 'item', id: note.itemId },
          { kind: 'place', id: a },
        ],
        add: [jazz],
      }),
    );
    for (const word of ['musique', 'SWING', 'jazz']) expect(search(session.document, word)).toHaveLength(2);
  });

  it('refuse les boucles et les mots déjà pris', () => {
    const session = newSession();
    const music = term(session, 'Musique', { synonyms: ['Zik'] });
    const jazz = term(session, 'Jazz', { broader: [music] });
    expect(session.execute('term.update', { id: music, broader: [jazz] })).toMatchObject({
      code: 'term-loop',
    });
    expect(session.execute('term.create', { label: 'zik' })).toMatchObject({ code: 'term-exists' });
  });

  it('fusionne deux termes', () => {
    const session = newSession();
    const music = term(session, 'Musique');
    const art = term(session, 'Art');
    const zik = term(session, 'Zik', { broader: [art], related: [music], synonyms: ['Son'] });
    const jazz = term(session, 'Jazz', { broader: [zik] });
    const a = addPlace(session, 'A').placeId;
    value(session.execute('object.tag', { targets: [{ kind: 'place', id: a }], add: [zik, music] }));
    value(session.execute('term.merge', { from: zik, into: music }));
    const { terms, places } = session.document;
    expect(places[a].tags).toEqual([music]);
    expect(terms[music]).toMatchObject({ synonyms: ['Zik', 'Son'], broader: [art], related: [] });
    expect(terms[jazz].broader).toEqual([music]);
  });

  it('supprimer un terme fait remonter les plus précis', () => {
    const session = newSession();
    const art = term(session, 'Art');
    const music = term(session, 'Musique', { broader: [art] });
    const jazz = term(session, 'Jazz', { broader: [music] });
    value(session.execute('term.delete', { id: music }));
    expect(session.document.terms[jazz].broader).toEqual([art]);
  });
});

describe('imports du navigateur', () => {
  it('complète sans doublon et range l’historique par site', () => {
    const session = newSession();
    const parentId = session.document.homeId;
    const folders = [
      {
        name: 'Favoris',
        pages: [{ url: 'https://a.fr/' }],
        folders: [{ name: 'Sous', pages: [{ url: 'https://b.fr/' }], folders: [] }],
      },
    ];
    expect(value(session.execute('import.folders', { parentId, folders })).added).toBe(2);
    expect(value(session.execute('import.folders', { parentId, folders })).added).toBe(0);
    const pages = [
      { url: 'https://a.fr/1', visits: 1 },
      { url: 'https://www.a.fr/2', visits: 9 },
      { url: 'chrome://x' },
    ];
    expect(value(session.execute('import.history', { placeName: 'Historique', pages }))).toEqual({
      added: 2,
      updated: 0,
      sites: 1,
    });
    const { places, placements, items } = session.document;
    const site = Object.values(places).find((p) => p.name === 'a.fr')!;
    expect(site.placementIds.map((id) => items[placements[id].target.id].fields.visits)).toEqual([9, 1]);
  });
});
