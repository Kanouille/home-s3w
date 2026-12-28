import { describe, expect, it } from 'vitest';
import type { Block } from '../src/domain/blocks';
import { emptyDocument, type Cell, type Grid, type Pose } from '../src/domain/document';
import { FLOOR_SHAPES } from '../src/domain/geometry';
import { onFloor, placeFloor } from '../src/domain/layout';
import { eyeOf, feetOf, OVERVIEW_START, settlePose, stand, startOf, walk } from '../src/domain/navigation';
import { sanitize } from '../src/domain/sanitize';
import { extractPlace, graft } from '../src/domain/transfer';
import { addPlace, newSession, value } from './helpers';

const box = (min: Cell, max: Cell, solid = true): Block => ({ id: 'b', min, max, solid, flat: true });
/** Accueil de 9 × 9 cases : colonnes −4 à 4, rangées −4 à 4. */
function groundWith(blocks: Block[] = [], grid?: Partial<Grid>) {
  const doc = emptyDocument();
  const home = doc.places[doc.homeId];
  return { floor: placeFloor(doc, home, { ...home.grid, ...grid }), blocks };
}
const close = (at: Cell, expected: Cell) => at.forEach((n, i) => expect(n).toBeCloseTo(expected[i], 1));

describe('marcher', () => {
  it('avance librement et s’arrête au bord du lieu', () => {
    close(walk(groundWith(), [0, 0, 0], 2, -1), [2, 0, -1]);
    const [x, , z] = walk(groundWith(), [0, 0, 0], 50, 0);
    expect(x).toBeGreaterThan(4.3);
    expect(x).toBeLessThanOrEqual(4.5);
    expect(z).toBe(0);
  });

  it('est arrêté par un mur, même très fin, et glisse le long', () => {
    const wall = groundWith([box([-4, 0, -1], [4, 2, -0.95])]);
    const [, , z] = walk(wall, [0, 0, 0], 0, -3);
    expect(z).toBeGreaterThan(-0.95 + 0.19);
    const slid = walk(wall, [0, 0, 0], 2, -2);
    expect(slid[0]).toBeCloseTo(2, 1);
    expect(slid[2]).toBeGreaterThan(-0.8);
  });

  it('traverse un cube creux', () => {
    close(walk(groundWith([box([-1, 0, -2], [1, 2, -1], false)]), [0, 0, 0], 0, -3), [0, 0, -3]);
  });

  it('monte un escalier, marche dessus et redescend', () => {
    const stairs = groundWith([
      box([-1, 0, -2], [1, 0.5, -1]),
      box([-1, 0, -3], [1, 1, -2]),
      box([-1, 0, -4], [1, 1.5, -3]),
    ]);
    close(walk(stairs, [0, 0, 0], 0, -1.5), [0, 0.5, -1.5]);
    close(walk(stairs, [0, 0, 0], 0, -3.5), [0, 1.5, -3.5]);
    close(walk(stairs, [0, 1.5, -3.5], 0, 3.5), [0, 0, 0]);
    // De côté, la même hauteur est trop haute.
    expect(walk(stairs, [3, 0, -3.5], -3, 0)[0]).toBeGreaterThan(1.1);
  });

  it('passe sous un cube suspendu s’il y a la place', () => {
    close(walk(groundWith([box([-4, 1.75, -2], [4, 2, -1])]), [0, 0, 0], 0, -3), [0, 0, -3]);
    expect(walk(groundWith([box([-4, 1, -2], [4, 2, -1])]), [0, 0, 0], 0, -3)[2]).toBeGreaterThan(-0.9);
  });

  it('se dégage d’un cube posé sur soi, et revient dans un lieu rétréci', () => {
    expect(stand(groundWith([box([-1, 0, -1], [1, 2, 1])]), [0, 0, 0])).toEqual([0, 2, 0]);
    expect(stand(groundWith([box([-1, 0.5, -1], [1, 3, 1])]), [0, 0, 0])).toEqual([0, 3, 0]);
    expect(stand(groundWith(), [20, 0, 0])).toEqual([4, 0, 0]);
  });
});

describe('positions de départ', () => {
  it('à pied : au bord avant, sur le sol, quelle que soit la forme du lieu', () => {
    for (const shape of FLOOR_SHAPES) {
      for (const width of [5, 8, 9]) {
        const ground = groundWith([], { shape, width });
        const doc = emptyDocument();
        const [x, level, z] = feetOf(startOf(doc.places[doc.homeId], 'walk', ground).eye);
        expect(onFloor(ground.floor, Math.round(x), Math.round(z))).toBe(true);
        expect(level).toBeCloseTo(0);
        expect(z).toBeGreaterThan(3);
      }
    }
  });

  it('à pied : derrière un mur posé au bord, et non dessus', () => {
    const doc = emptyDocument();
    const ground = groundWith([box([-4.5, 0, 4.25], [4.5, 3, 4.5])]);
    const [, level, z] = feetOf(startOf(doc.places[doc.homeId], 'walk', ground).eye);
    expect(level).toBeCloseTo(0);
    expect(z).toBeLessThan(4.1);
  });

  it('remet une position enregistrée sur ses pieds, sans tourner la tête', () => {
    const pose: Pose = { eye: eyeOf([0, 0, 0]), look: [0, 1.6, -4] };
    const raised = settlePose(pose, 'walk', groundWith([box([-1, 0, -1], [1, 0.5, 1])]));
    expect(raised.eye[1]).toBeCloseTo(1.6 + 0.55);
    expect(raised.look[1]).toBeCloseTo(1.6 + 0.55);
    expect(settlePose(OVERVIEW_START, 'overview', groundWith())).toBe(OVERVIEW_START);
  });
});

describe('navigation d’un lieu', () => {
  const pose: Pose = { eye: [1, 1.6, 2], look: [1, 1.6, -2] };

  it('s’enregistre, s’annule et suit le lieu à l’export', () => {
    const session = newSession();
    const { placeId } = addPlace(session, 'Musée');
    value(session.execute('place.setNavigation', { id: placeId, navigation: 'walk' }));
    value(session.execute('place.setStart', { id: placeId, navigation: 'walk', pose }));
    const saved = { navigation: 'walk', starts: { walk: pose } };
    expect(session.document.places[placeId]).toMatchObject(saved);
    const read = sanitize(JSON.parse(JSON.stringify(session.document)));
    expect(read.places[placeId]).toMatchObject(saved);
    const other = emptyDocument();
    expect(other.places[graft(other, extractPlace(read, placeId))]).toMatchObject(saved);

    value(session.execute('place.setStart', { id: placeId, navigation: 'walk', pose: null }));
    value(session.execute('place.setNavigation', { id: placeId, navigation: 'overview' }));
    expect(session.document.places[placeId]).not.toHaveProperty('starts');
    expect(session.document.places[placeId]).not.toHaveProperty('navigation');
    session.undo();
    expect(session.document.places[placeId].navigation).toBe('walk');
  });

  it('refuse ou écarte une position illisible', () => {
    const session = newSession();
    const id = session.document.homeId;
    const blind = { eye: pose.eye, look: pose.eye };
    expect(session.execute('place.setStart', { id, navigation: 'walk', pose: blind }).ok).toBe(false);
    const doc = JSON.parse(JSON.stringify(session.document));
    Object.assign(doc.places[id], { navigation: 'fly', starts: { walk: blind, overview: 3 } });
    expect(sanitize(doc).places[id]).not.toHaveProperty('navigation');
    expect(sanitize(doc).places[id]).not.toHaveProperty('starts');
  });
});
