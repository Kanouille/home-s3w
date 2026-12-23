import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { assetRef, usedAssets } from '../src/domain/assets';
import { emptyDocument, type SeuilDocument } from '../src/domain/document';
import { findProblems } from '../src/domain/integrity';
import { convertLegacy } from '../src/domain/legacy';
import { sanitize } from '../src/domain/sanitize';
import { collectUnused, loadAsset, putAssets, saveAsset } from '../src/storage/asset-storage';
import { createBackup, readBackup } from '../src/storage/backup';
import { addNote, addPlace, newSession, value } from './helpers';

const PIXEL = 'data:image/png;base64,iVBORw0KGgo=';

const LEGACY = {
  look: { decor: 'jardin-zen', mode: 'sombre' },
  groups: [
    {
      name: 'Musique',
      pos: [2, 0, -1],
      rot: 90,
      shape: 'cercle',
      color: '#FF0000',
      grid: { w: 9, d: 12, levels: 3, shape: 'losange' },
      ret: [1, 0, 1],
      links: [
        {
          title: 'Site',
          url: 'https://exemple.fr/',
          visits: 4,
          icon: PIXEL,
          shape: 'cylindre',
          size: [2, 1, 1],
          pos: [0, 1, 0],
        },
        { title: 'Vue', url: '', photo: PIXEL },
        { title: '', url: '', kind: 'note', text: '# Bonjour\nsuite' },
        { title: 'Flux', url: 'https://exemple.fr/rss', kind: 'rss' },
        { title: 'Carte', url: '', kind: 'embed', text: '<iframe></iframe>' },
        { title: 'Refusé', url: 'javascript:alert(1)' },
      ],
      subgroups: [{ name: 'Jazz', links: [], subgroups: [] }],
    },
  ],
};

describe('conversion depuis Seuil 0.x', () => {
  const { document: doc, assets } = convertLegacy(LEGACY);
  const byTitle = (title: string) => Object.values(doc.items).find((item) => item.title === title)!;

  it('garde lieux, positions, formes et apparences', () => {
    expect(findProblems(doc)).toEqual([]);
    const music = Object.values(doc.places).find((p) => p.name === 'Musique')!;
    const gate = Object.values(doc.placements).find((p) => p.target.id === music.id)!;
    expect(doc.places[doc.homeId]).toMatchObject({
      look: { decor: 'zen-garden', mode: 'dark' },
      grid: { width: 15, depth: 19, levels: 5 },
    });
    expect(music).toMatchObject({
      color: '#ff0000',
      grid: { width: 9, depth: 12, shape: 'diamond' },
      returnCell: [1, 0, 1],
    });
    expect(gate).toMatchObject({ cell: [2, 0, -1], angle: 90, shape: 'circle' });
  });

  it('donne un type à chaque élément', () => {
    expect(byTitle('Site')).toMatchObject({
      type: 'link',
      fields: { url: 'https://exemple.fr/', visits: 4 },
    });
    expect(byTitle('Vue').type).toBe('photo');
    expect(byTitle('Bonjour')).toMatchObject({ type: 'note', fields: { body: '# Bonjour\nsuite' } });
    expect(byTitle('Flux').type).toBe('feed');
    expect(byTitle('Carte').type).toBe('embed');
    expect(Object.keys(doc.items)).toHaveLength(5);
  });

  it('sort les images du document, une seule fois chacune', () => {
    expect(JSON.stringify(doc)).not.toContain('data:image');
    expect(assets).toEqual({ [assetRef(PIXEL)]: PIXEL });
    expect([...usedAssets(doc)]).toEqual([assetRef(PIXEL)]);
  });
});

describe('relecture', () => {
  it('rend un document sain à l’identique', () => {
    const { document: doc } = convertLegacy(LEGACY);
    expect(sanitize(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
  });

  it('refuse un format inconnu', () => {
    for (const bad of [null, {}, { format: 'seuil', version: 2, homeId: 'x' }])
      expect(() => sanitize(bad)).toThrow();
  });

  it('garde un élément d’un type inconnu', () => {
    const session = newSession();
    const a = addPlace(session, 'A').placeId;
    const { itemId } = addNote(session, a, 'x');
    const doc = structuredClone(session.document) as SeuilDocument;
    doc.items[itemId] = { ...doc.items[itemId], type: 'recipe', fields: { servings: 4 } };
    expect(sanitize(doc).items[itemId]).toMatchObject({ type: 'recipe', fields: { servings: 4 } });
  });

  it('répare boucles, lieux isolés et présences perdues', () => {
    const doc = emptyDocument();
    const place = (id: string, placementIds: string[]) => ({
      id,
      name: id,
      tags: ['fantome'],
      placementIds,
      grid: { width: 9, depth: 9, levels: 3 },
    });
    const gate = (id: string, placeId: string, to: string) => ({
      id,
      placeId,
      target: { kind: 'place' as const, id: to },
      kind: 'instance' as const,
    });
    doc.places.a = place('a', ['ab', 'ab', 'absent']);
    doc.places.b = place('b', []);
    doc.placements.ab = gate('ab', 'a', 'b');
    doc.placements.ba = gate('ba', 'b', 'a');
    doc.placements.vide = gate('vide', 'a', 'nulle-part');
    doc.items.seul = { id: 'seul', type: 'note', title: 'x', fields: {}, tags: [] };
    const fixed = sanitize(doc);
    expect(findProblems(fixed)).toEqual([]);
    expect(Object.keys(fixed.places)).toHaveLength(3);
    expect(fixed.items.seul).toBeUndefined();
  });

  it('résiste à des données au hasard', () => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const pick = () => `n${random(6)}`;
    for (let round = 0; round < 300; round++) {
      const doc = emptyDocument() as SeuilDocument;
      const home = doc.homeId;
      for (let i = 0; i < 6; i++) {
        doc.places[`n${i}`] = {
          ...doc.places[home],
          id: `n${i}`,
          placementIds: [pick(), pick()],
          tags: [pick()],
        };
        doc.terms[`n${i}`] = {
          id: `n${i}`,
          label: `t${random(5)}`,
          synonyms: [`t${random(5)}`],
          broader: [pick(), pick()],
          related: [pick()],
        };
      }
      for (let i = 0; i < 9; i++) {
        const target = { kind: 'place' as const, id: random(8) ? pick() : home };
        doc.placements[`n${i}`] = {
          id: `n${i}`,
          placeId: random(4) ? pick() : home,
          target,
          kind: random(4) ? 'instance' : 'shortcut',
        };
      }
      expect(findProblems(sanitize(doc))).toEqual([]);
    }
  });
});

describe('images et sauvegardes', () => {
  it('garde un jour une image devenue inutile', async () => {
    const ref = await saveAsset(PIXEL);
    expect(await loadAsset(ref)).toBe(PIXEL);
    expect(await collectUnused(new Set())).toBe(0);
    expect(await collectUnused(new Set(), Date.now() + 2 * 86_400_000)).toBe(1);
    expect(await loadAsset(ref)).toBeNull();
  });

  it('exporte un lieu avec ses images et le réimporte à côté', async () => {
    const { document: doc, assets } = convertLegacy(LEGACY);
    await putAssets(assets);
    const session = newSession(doc);
    const music = Object.values(doc.places).find((p) => p.name === 'Musique')!;
    const tag = value(session.execute('term.create', { label: 'Son' })).termId;
    value(session.execute('object.tag', { targets: [{ kind: 'place', id: music.id }], add: [tag] }));
    const backup = readBackup(JSON.stringify(await createBackup(session.document, music.id)));
    expect(backup).toMatchObject({ scope: 'place', assets });
    const copyId = value(session.importPlace(backup.document, doc.homeId, 'Copie'));
    const copy = session.document.places[copyId];
    expect(copy).toMatchObject({ name: 'Copie', tags: [tag] });
    expect(copy.placementIds).toHaveLength(6);
    expect(Object.keys(session.document.terms)).toHaveLength(1);
    expect(session.document.places[music.id].name).toBe('Musique');
  });

  it('lit l’export d’un lieu fait par Seuil 0.x', () => {
    const backup = readBackup(
      JSON.stringify({ ...LEGACY, seuil: { kind: 'lieu', name: 'Musique', from: 'Accueil' } }),
    );
    expect(backup.scope).toBe('place');
    expect(backup.document.places[backup.document.homeId].name).toBe('Musique');
  });
});
