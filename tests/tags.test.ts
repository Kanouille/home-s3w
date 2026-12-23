import { describe, expect, it } from 'vitest';
import type { Id } from '../src/domain/document';
import { findProblems } from '../src/domain/integrity';
import { bodiesIn, layOut, placeFloor } from '../src/domain/layout';
import { countTagged, isGenerated, TAGS_ID, termPlaceId, withTagPlaces } from '../src/domain/tag-places';
import { defaultTrail, repairTrail } from '../src/domain/trail';
import { newSession, value } from './helpers';

/** Musique > Jazz ; un lien « jazz », un lien « musique », un lieu « jazz ». */
function setup() {
  const session = newSession();
  const home = session.document.homeId;
  const term = (label: string, broader: Id[] = []) =>
    value(session.execute('term.create', { label, broader })).termId;
  const music = term('Musique');
  const jazz = term('Jazz', [music]);
  const link = (title: string, tags: Id[]) =>
    value(
      session.execute('item.create', {
        placeId: home,
        items: [{ type: 'link', title, fields: { url: `https://${title}.example` }, tags }],
      }),
    ).created[0];
  const coltrane = link('coltrane', [jazz]);
  const radio = link('radio', [music]);
  const club = value(session.execute('place.create', { parentId: home, name: 'Club' }));
  value(session.execute('object.tag', { targets: [{ kind: 'place', id: club.placeId }], add: [jazz] }));
  return { session, home, music, jazz, coltrane, radio, club };
}
const targetsIn = (doc: ReturnType<typeof withTagPlaces>, placeId: Id) =>
  doc.places[placeId].placementIds.map((id) => doc.placements[id].target.id);

describe('lieux de tags', () => {
  it('montre les termes plus précis, puis les objets du terme et de ses termes plus précis', () => {
    const { session, music, jazz, coltrane, radio, club } = setup();
    const view = withTagPlaces(session.document);
    expect(targetsIn(view, TAGS_ID)).toEqual([termPlaceId(music)]);
    const inMusic = targetsIn(view, termPlaceId(music));
    expect(inMusic.slice(0, 2)).toEqual([termPlaceId(jazz), club.placeId]);
    expect(new Set(inMusic.slice(2))).toEqual(new Set([coltrane.itemId, radio.itemId]));
    expect(countTagged(view, music)).toBe(3);
    expect(countTagged(view, jazz)).toBe(2);
  });

  it('ne modifie pas le document, et n’est calculé qu’une fois', () => {
    const { session } = setup();
    const doc = session.document;
    const before = JSON.stringify(doc);
    expect(withTagPlaces(doc)).toBe(withTagPlaces(doc));
    expect(JSON.stringify(doc)).toBe(before);
    expect(Object.keys(doc.placements).some(isGenerated)).toBe(false);
    expect(findProblems(doc)).toEqual([]);
  });

  it('se rejoint depuis l’Accueil, par le terme plus large', () => {
    const { session, home, music, jazz } = setup();
    const view = withTagPlaces(session.document);
    const trail = [home, TAGS_ID, termPlaceId(music), termPlaceId(jazz)];
    expect(defaultTrail(view, termPlaceId(jazz))).toEqual(trail);
    expect(repairTrail(view, trail)).toEqual(trail);
    session.execute('term.delete', { id: jazz });
    expect(repairTrail(withTagPlaces(session.document), trail)[0]).toBe(home);
  });

  it('un objet qui porte le terme et un terme plus précis n’y est qu’une fois', () => {
    const { session, music, coltrane } = setup();
    session.execute('object.tag', { targets: [{ kind: 'item', id: coltrane.itemId }], add: [music] });
    const inMusic = targetsIn(withTagPlaces(session.document), termPlaceId(music));
    expect(inMusic.filter((id) => id === coltrane.itemId)).toHaveLength(1);
  });

  it('s’agrandit assez pour tout montrer', () => {
    const { session, home, music } = setup();
    const items = Array.from({ length: 400 }, (_, i) => ({
      type: 'note',
      title: `n${i}`,
      fields: { body: 'x' },
      tags: [music],
    }));
    session.execute('item.create', { placeId: home, items });
    const view = withTagPlaces(session.document);
    const place = view.places[termPlaceId(music)];
    const floor = placeFloor(view, place);
    const cells = [...layOut(bodiesIn(view, place.id), floor).values()];
    expect(cells).toHaveLength(404);
    expect(cells.every(([, , z]) => z >= floor.minZ)).toBe(true);
  });
});

describe('porte « Tags » de l’Accueil', () => {
  it('ne déloge aucun élément posé au fond à gauche', () => {
    const { session, home, radio } = setup();
    const { minX, minZ } = placeFloor(session.document, session.document.places[home]);
    session.execute('placement.move', { ids: [radio.placementId], at: [minX + 3, 0, minZ + 3] });
    const taken = session.document.placements[radio.placementId].cell!;
    // Comme un document enregistré avant que cette porte n'existe.
    const doc = structuredClone(session.document);
    doc.placements[radio.placementId].cell = [minX, 0, minZ];
    const floor = placeFloor(doc, doc.places[home]);
    expect(floor.returnCell).toEqual([minX + 1, 0, minZ]);
    expect(layOut(bodiesIn(doc, home), floor).get(radio.placementId)).toEqual([minX, 0, minZ]);
    expect(taken).toEqual([minX + 3, 0, minZ + 3]);
  });

  it('se déplace, et revient à sa place', () => {
    const { session, home } = setup();
    value(session.execute('place.setReturn', { id: home, at: [2, 0, -1] }));
    expect(placeFloor(session.document, session.document.places[home]).returnCell).toEqual([2, 0, -1]);
    value(session.execute('place.setReturn', { id: home, at: null, angle: null }));
    expect(session.document.places[home].returnCell).toBeUndefined();
  });
});
