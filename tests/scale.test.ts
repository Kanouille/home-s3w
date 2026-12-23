import { expect, it } from 'vitest';
import { Session } from '../src/commands/session';
import { emptyDocument } from '../src/domain/document';
import { addPlace, value } from './helpers';

// Seuils larges : ils n'attrapent qu'un coût devenu quadratique, pas une machine un peu lente.
it('reste rapide avec 5 000 éléments', () => {
  const session = new Session(emptyDocument());
  const time = (work: () => void) => {
    const start = performance.now();
    work();
    return Math.round(performance.now() - start);
  };
  const pages = Array.from({ length: 5000 }, (_, i) => ({
    url: `https://site${i % 200}.fr/${i}`,
    visits: i,
  }));
  const times = {
    import: time(() => value(session.execute('import.history', { placeName: 'Historique', pages }))),
    create: time(() => addPlace(session, 'A')),
    remove: time(() => {
      const gate = Object.values(session.document.placements).find(
        (p) => session.document.places[p.target.id]?.name === 'Historique',
      )!;
      value(session.execute('placement.remove', { ids: [gate.id] }));
    }),
  };
  console.log(times);
  expect(times.import).toBeLessThan(5000);
  expect(times.create).toBeLessThan(500);
  expect(times.remove).toBeLessThan(2000);
});

it('reste rapide avec 3 000 notes dans un seul lieu', () => {
  const session = new Session(emptyDocument());
  const { placeId } = addPlace(session, 'A');
  const items = Array.from({ length: 3000 }, (_, i) => ({ type: 'note', title: `${i}`, fields: {} }));
  const start = performance.now();
  value(session.execute('item.create', { placeId, items }));
  const created = performance.now();
  value(
    session.execute('placement.move', {
      ids: session.document.places[placeId].placementIds.slice(0, 200),
      at: [1, 1, 0],
    }),
  );
  const moved = performance.now();
  console.log({ create: Math.round(created - start), move: Math.round(moved - created) });
  expect(created - start).toBeLessThan(5000);
  expect(moved - created).toBeLessThan(1000);
});
