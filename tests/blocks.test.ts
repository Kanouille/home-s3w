import { describe, expect, it } from 'vitest';
import {
  blocksIn,
  castOnBlocks,
  fitBlock,
  landOn,
  openCell,
  positionOf,
  snapBlock,
  stackLevel,
} from '../src/domain/blocks';
import type { Cell, Id, Size } from '../src/domain/document';
import { bodiesIn, layOut, placeFloor, spotOf } from '../src/domain/layout';
import { sanitize } from '../src/domain/sanitize';
import type { Session } from '../src/commands/session';
import { addNote, addPlace, newSession, value } from './helpers';

function addBlock(session: Session, at: Cell, size: Size = [1, 1, 1], opacity?: number, placeId?: Id) {
  const fields = opacity === undefined ? {} : { opacity };
  const items = [{ type: 'block', fields, size }];
  const { homeId } = session.document;
  return value(session.execute('item.create', { placeId: placeId ?? homeId, at, items })).created[0];
}
const home = (session: Session) => {
  const doc = session.document;
  const floor = placeFloor(doc, doc.places[doc.homeId]);
  return { doc, floor, blocks: blocksIn(doc, doc.homeId, floor) };
};
/** Où une présence de l'Accueil est réellement montrée. */
function shownAt(session: Session, id: Id): Cell {
  const { doc, floor } = home(session);
  return positionOf(spotOf(doc.placements[id], layOut(bodiesIn(doc, doc.homeId), floor).get(id)!));
}
const move = (session: Session, ids: Id[], at: Cell) => value(session.execute('placement.move', { ids, at }));

describe('cubes', () => {
  it('se pose au quart de case, et traverse objets et cubes', () => {
    const session = newSession();
    const note = addNote(session, session.document.homeId, 'Idée', [1, 0, 0]);
    const a = addBlock(session, [1, 0, 0], [3, 2, 3], 0.4);
    const b = addBlock(session, [1.25, 0.5, 0], [1, 0.05, 1]);
    expect(shownAt(session, note.placementId)).toEqual([1, 0, 0]);
    expect(shownAt(session, a.placementId)).toEqual([1, 0, 0]);
    expect(shownAt(session, b.placementId)).toEqual([1.25, 0.5, 0]);
  });

  it('reste dans les limites du lieu', () => {
    const { floor } = home(newSession()); // 9 × 9 cases, 3 niveaux
    expect(fitBlock(floor, [-9, 9, 0], [0.05, 2, 1])).toEqual([-4.475, 1, 0]);
    expect(fitBlock(floor, [3, 1, 0], [40, 12, 1])).toEqual([0, 0, 0]);
  });

  it('aligne ses bords, pas son milieu', () => {
    expect(snapBlock([0.6, 0.3, 0.1], [0.05, 1, 1])).toEqual([0.525, 0.25, 0]);
  });

  it('s’empile dessus, ou passe dessous s’il y a la place', () => {
    const session = newSession();
    addBlock(session, [0, 2, 0], [3, 0.1, 3]);
    const { blocks } = home(session);
    expect(stackLevel(blocks, [0, 0, 0], [1, 2, 1])).toBe(0);
    expect(stackLevel(blocks, [0, 0, 0], [1, 2.5, 1])).toBe(2.1);
    expect(stackLevel(blocks, [3, 0, 0], [1, 2.5, 1])).toBe(0);
  });

  it('ce qui est posé dessus prend sa hauteur exacte, et y reste quand le cube s’en va', () => {
    const session = newSession();
    const shelf = addBlock(session, [0, 1.25, 0], [3, 0.1, 1]);
    const note = addNote(session, session.document.homeId, 'Idée', [1, 1, 0]);
    expect(shownAt(session, note.placementId)[1]).toBeCloseTo(1.35);
    move(session, [shelf.placementId], [0, 0, 3]);
    expect(shownAt(session, note.placementId)[1]).toBeCloseTo(1.35);
    value(session.execute('placement.remove', { ids: [shelf.placementId] }));
    expect(shownAt(session, note.placementId)[1]).toBeCloseTo(1.35);
    move(session, [note.placementId], [1, 0, 0]);
    expect(session.document.placements[note.placementId].mount).toBeUndefined();
  });

  it('une sélection garde sa disposition, au quart de case près', () => {
    const session = newSession();
    const shelf = addBlock(session, [0, 0, 0], [3, 0.3, 1]);
    const note = addNote(session, session.document.homeId, 'Idée', [1, 0, 0]);
    move(session, [shelf.placementId, note.placementId], [0.25, 0.5, 1]);
    const [x, y, z] = shownAt(session, note.placementId);
    expect([x, y, z].map((n) => Number(n.toFixed(3)))).toEqual([1.25, 0.8, 1]);
  });

  it('un rayon s’arrête sur la première face, et traverse un cube creux', () => {
    const session = newSession();
    addBlock(session, [0, 0, 2], [3, 2, 1], 0.5);
    addBlock(session, [0, 0, 0], [3, 2, 0.05]);
    const { blocks, floor } = home(session);
    const hit = castOnBlocks(blocks, [0.3, 1.5, 9], [0, 0, -1])!;
    expect(hit).toMatchObject({ axis: 2, side: 1 });
    const spot = landOn(blocks, hit, floor, true)!;
    expect(spot.mount!.facing).toBe(0);
    expect(positionOf(spot)[0]).toBeCloseTo(0.25);
    expect(positionOf(spot)[2]).toBeCloseTo(0.025);
    expect(landOn(blocks, hit, floor, false)).toBeNull(); // une porte ne s'accroche pas
    const top = castOnBlocks(blocks, [1, 9, 0], [0, -1, 0])!;
    expect(landOn(blocks, top, floor, false)?.cell).toEqual([1, 2, 0]);
  });

  it('des objets accrochés se côtoient sans se chasser, et une porte est refusée', () => {
    const session = newSession();
    const { homeId } = session.document;
    addBlock(session, [0, 0, 0], [3, 3, 0.05]);
    const mount = { offset: [0, 0, 0.025] as Cell, facing: 0 };
    const ids = ['a', 'b'].map((title) => addNote(session, homeId, title, [2, 0, 2]).placementId);
    for (const id of ids) value(session.execute('placement.move', { ids: [id], at: [0, 1, 0], mount }));
    for (const id of ids) expect(shownAt(session, id)).toEqual([0, 1, 0.025]);
    const { placementId } = addPlace(session, 'A');
    expect(session.execute('placement.move', { ids: [placementId], at: [0, 1, 0], mount })).toMatchObject({
      ok: false,
      code: 'invalid-params',
    });
  });

  it('rien ne se range de soi-même dans un cube opaque', () => {
    const session = newSession();
    const { homeId } = session.document;
    addBlock(session, [0, 0, 0], [9, 1, 9]);
    const note = addNote(session, homeId, 'Idée');
    const { blocks, floor } = home(session);
    expect(shownAt(session, note.placementId)[1]).toBeGreaterThan(0);
    expect(openCell(blocks, floor, [0, 0, 0])).toEqual([0, 1, 0]);
  });

  it('garde sa disposition d’un lieu à l’autre', () => {
    const session = newSession();
    const { placeId } = addPlace(session, 'A');
    const wall = addBlock(session, [1.25, 0.5, 0], [0.05, 2, 3]);
    value(session.execute('placement.move', { ids: [wall.placementId], placeId }));
    expect(session.document.placements[wall.placementId].cell).toEqual([1.25, 0.5, 0]);
  });

  it('se relit tel quel ; dimensions et opacité sont bornées', () => {
    const session = newSession();
    const wall = addBlock(session, [0.525, 0.25, 0], [0.05, 3, 9], 0.3);
    const note = addNote(session, session.document.homeId, 'Idée', [2, 0, 0]);
    const mount = { offset: [0, 0, 0.025] as Cell, facing: 0 };
    value(session.execute('placement.move', { ids: [note.placementId], at: [0, 1, 0], mount }));
    expect(sanitize(JSON.parse(JSON.stringify(session.document)))).toEqual(session.document);
    value(session.execute('placement.resize', { ids: [wall.placementId], size: [0, 99, 0.33] }));
    expect(session.document.placements[wall.placementId].size).toEqual([0.05, 12, 0.35]);
    const items = [{ id: wall.itemId, fields: { opacity: 0 } }];
    expect(session.execute('item.update', { items })).toMatchObject({ ok: false, code: 'field-invalid' });
  });

  it('un raccourci vers un cube supprimé reste affichable', () => {
    const session = newSession();
    const { homeId } = session.document;
    const wall = addBlock(session, [0.25, 0.5, 0], [9, 3, 0.05]);
    const { placementIds } = value(
      session.execute('placement.shortcut', { ids: [wall.placementId], placeId: homeId, at: [0.25, 0, 2] }),
    );
    value(session.execute('placement.remove', { ids: [wall.placementId] }));
    expect(shownAt(session, placementIds[0]).every(Number.isInteger)).toBe(true);
  });
});
