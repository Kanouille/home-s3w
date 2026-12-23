import { describe, expect, it } from 'vitest';
import type { Id } from '../src/domain/document';
import { firstLine, toBlocks } from '../src/domain/markdown';
import { relationsOf } from '../src/domain/relations';
import { sanitize } from '../src/domain/sanitize';
import { extractPlace } from '../src/domain/transfer';
import { addPlace, newSession, value } from './helpers';

function create(
  session: ReturnType<typeof newSession>,
  type: string,
  title: string,
  fields: Record<string, unknown> = {},
  placeId: Id = session.document.homeId,
) {
  return value(session.execute('item.create', { placeId, items: [{ type, title, fields }] })).created[0];
}

describe('fiches', () => {
  it('valide dates, courriel, téléphone et coordonnées', () => {
    const session = newSession();
    const refused = (type: string, fields: Record<string, unknown>) =>
      session.execute('item.create', {
        placeId: session.document.homeId,
        items: [{ type, title: 'x', fields }],
      });
    expect(refused('contact', { email: 'paul' })).toMatchObject({ code: 'field-invalid', subject: 'email' });
    expect(refused('contact', { phone: 'javascript:1' })).toMatchObject({ subject: 'phone' });
    expect(refused('event', { start: '2026-02-31' })).toMatchObject({ subject: 'start' });
    expect(refused('location', { latitude: 91 })).toMatchObject({ subject: 'latitude' });
    const { itemId } = create(session, 'event', 'Fête', { start: '2026-12-23T20:00', end: '2026-12-24' });
    expect(session.document.items[itemId].fields).toEqual({ start: '2026-12-23T20:00', end: '2026-12-24' });
  });

  it('une relation se lit des deux côtés et part avec son objet', () => {
    const session = newSession();
    const paul = create(session, 'contact', 'Paul');
    const party = create(session, 'event', 'Fête', { participants: [paul.itemId] });
    expect(relationsOf(session.document.items, paul.itemId)).toEqual([
      { key: 'participants', inverse: true, itemId: party.itemId },
    ]);
    value(session.execute('placement.remove', { ids: [paul.placementId] }));
    expect(session.document.items[party.itemId].fields).toEqual({});
    session.undo();
    expect(session.document.items[party.itemId].fields).toEqual({ participants: [paul.itemId] });
  });

  it('« related » est réciproque, à l’ajout comme au retrait', () => {
    const session = newSession();
    const a = create(session, 'note', 'A').itemId;
    const b = create(session, 'link', 'B', { url: 'https://b.fr', related: [a] }).itemId;
    expect(session.document.items[a].fields.related).toEqual([b]);
    value(session.execute('item.update', { items: [{ id: a, fields: { related: null } }] }));
    expect(session.document.items[b].fields.related).toBeUndefined();
  });

  it('refuse une relation vers soi, vers le mauvais type ou vers rien', () => {
    const session = newSession();
    const note = create(session, 'note', 'A').itemId;
    const event = create(session, 'event', 'E').itemId;
    for (const [id, fields] of [
      [note, { related: [note] }],
      [event, { participants: [note] }],
      [event, { related: ['inconnu'] }],
    ] as const)
      expect(session.execute('item.update', { items: [{ id, fields }] })).toMatchObject({
        code: 'field-invalid',
      });
  });

  it('un document abîmé est réparé', () => {
    const session = newSession();
    const a = create(session, 'note', 'A').itemId;
    const b = create(session, 'note', 'B', { related: [a] }).itemId;
    const raw = structuredClone(session.document);
    raw.items[a].fields = {};
    raw.items[b].fields.related = [a, 'disparu', b];
    const doc = sanitize(raw);
    expect(doc.items[a].fields.related).toEqual([b]);
    expect(doc.items[b].fields.related).toEqual([a]);
  });

  it('exporter puis importer un lieu garde les relations internes', () => {
    const session = newSession();
    const { placeId } = addPlace(session, 'Amis');
    const outside = create(session, 'contact', 'Dehors').itemId;
    const paul = create(session, 'contact', 'Paul', {}, placeId).itemId;
    create(session, 'event', 'Fête', { participants: [outside, paul] }, placeId);
    value(session.importPlace(extractPlace(session.document, placeId), session.document.homeId, 'Copie'));
    const [, copy] = Object.values(session.document.items).filter((item) => item.title === 'Fête');
    const [copied, ...others] = copy.fields.participants as Id[];
    expect(others).toEqual([]);
    expect(copied).not.toBe(paul);
    expect(session.document.items[copied].title).toBe('Paul');
  });
});

describe('markdown', () => {
  const plain = (source: string) =>
    toBlocks(source).map(({ kind, level, marker, checked, spans }) => [
      kind,
      level,
      marker ?? (checked === undefined ? '' : checked),
      spans.map((s) => s.text).join(''),
    ]);

  it('rend les blocs sans leurs signes', () => {
    expect(
      plain('# Titre #\n\nun *mot* et\nla suite\n\n- a\n  - b\n1. c\n\n> cité\n\n---\n\n```js\nx = 1\n```'),
    ).toEqual([
      ['heading', 1, '', 'Titre'],
      ['text', 0, '', 'un mot et\nla suite'],
      ['text', 1, '•', 'a'],
      ['text', 2, '•', 'b'],
      ['text', 1, '1.', 'c'],
      ['quote', 0, '', 'cité'],
      ['rule', 0, '', ''],
      ['code', 0, '', 'x = 1'],
    ]);
  });

  it('distingue styles, liens et cases à cocher', () => {
    expect(toBlocks('**gras** [site](https://a.fr "t") `c` ~~non~~ \\*')[0].spans).toEqual([
      { text: 'gras', bold: true },
      { text: ' ' },
      { text: 'site', link: true },
      { text: ' ' },
      { text: 'c', code: true },
      { text: ' ' },
      { text: 'non', strike: true },
      { text: ' ' },
      { text: '*' },
    ]);
    expect(toBlocks('- [x] fait\n- [ ] à faire').map((b) => b.checked)).toEqual([true, false]);
  });

  it('tire un titre de la première ligne', () => {
    expect(firstLine('\n## **Courses** du _jour_\n- pain')).toBe('Courses du jour');
    expect(firstLine('---\n\n- [ ] pain')).toBe('pain');
    expect(firstLine('')).toBe('');
  });
});
