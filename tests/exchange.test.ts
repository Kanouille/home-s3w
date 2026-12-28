import { describe, expect, it } from 'vitest';
import type { Item } from '../src/domain/document';
import { toDraft, type ReadCard } from '../src/domain/exchange/card';
import { readEvents, writeEvents } from '../src/domain/exchange/icalendar';
import { readContacts, writeContacts } from '../src/domain/exchange/vcard';
import { addPlace, newSession, value } from './helpers';

const file = (...lines: string[]) => lines.join('\r\n');
const vcard = (...lines: string[]) => file('BEGIN:VCARD', ...lines, 'END:VCARD');
const event = (...lines: string[]) =>
  file('BEGIN:VCALENDAR', 'BEGIN:VEVENT', ...lines, 'END:VEVENT', 'END:VCALENDAR');
const draft = (card: ReadCard) => toDraft(card, (key) => key);
const local = (iso: string) => {
  const d = new Date(iso);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
};

describe('vCard', () => {
  it('lit une carte, et garde dans les notes ce qui n’a pas de champ', () => {
    const [card] = readContacts(
      vcard(
        'VERSION:3.0',
        'FN:Paul Martin',
        'item1.TEL;TYPE=HOME:04 78 00 00 00',
        'TEL;TYPE=CELL,PREF:+33 6 12 34 56 78',
        'EMAIL:pas-un-courriel',
        'ORG:Atelier Nord;Études',
        'ADR;TYPE=WORK:;;12\\, rue des Lilas;Lyon;;69003;France',
        'BDAY:19800402',
        'NOTE:ligne 1\\nligne',
        '  2',
        'CATEGORIES:Amis,* myContacts',
        'PHOTO;VALUE=URI:https://exemple.fr/p.jpg',
        'UID:abc',
      ),
    );
    expect(draft(card)).toEqual({
      type: 'contact',
      title: 'Paul Martin',
      fields: {
        uid: 'abc',
        phone: '+33 6 12 34 56 78',
        organization: 'Atelier Nord, Études',
        address: '12, rue des Lilas, 69003 Lyon, France',
        birthday: '1980-04-02',
        body: 'ligne 1\nligne 2\n\n- phone : 04 78 00 00 00\n- email : pas-un-courriel',
      },
    });
    expect(card.tags).toEqual(['Amis']);
    expect(card.photo).toBeUndefined();
  });

  it('lit la version 2.1 : quoted-printable, noms séparés, photo incluse', () => {
    const [card] = readContacts(
      vcard(
        'VERSION:2.1',
        'N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:L=C3=A9ger;Zo=',
        '=C3=A9;;;',
        'TEL;CELL:0612345678',
        'PHOTO;ENCODING=BASE64;JPEG:/9j/',
        ' AAAA',
        'BDAY:--0402',
      ),
    );
    expect(card).toMatchObject({ title: 'Zoé Léger', photo: 'data:image/jpeg;base64,/9j/AAAA' });
    expect(card.extras).toEqual([{ key: 'birthday', value: '02/04' }]);
  });

  it('relit ce qu’il écrit', () => {
    const fields = {
      phone: '+33 6 12',
      email: 'zoe@exemple.fr',
      address: '1, rue A; bât. B',
      birthday: '1980-04-02',
      body: `# Été\n- « é\\n » ${'é'.repeat(90)}\nEND:VCARD`,
    };
    const item: Item = { id: 'z', type: 'contact', title: 'Zoé, dite Z', fields, tags: [] };
    const text = writeContacts([{ item, tags: ['a,b', 'c'] }]);
    for (const line of text.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThan(76);
    const [card, ...others] = readContacts(text);
    expect(others).toEqual([]);
    expect(card.tags).toEqual(['a,b', 'c']);
    expect(draft(card)).toMatchObject({ title: item.title, fields: { ...fields, uid: 'z@seuil' } });
  });
});

describe('iCalendar', () => {
  it('convertit fuseaux, journées entières et durées', () => {
    const dates = (...lines: string[]) => {
      const { start, end } = readEvents(event('SUMMARY:x', ...lines))[0].fields;
      return [start, end];
    };
    expect(dates('DTSTART:20260701T100000Z')).toEqual([local('2026-07-01T10:00Z'), '']);
    expect(dates('DTSTART;TZID=America/New_York:20260701T100000', 'DURATION:PT1H30M')).toEqual([
      local('2026-07-01T14:00Z'),
      local('2026-07-01T15:30Z'),
    ]);
    expect(dates('DTSTART;TZID="Romance Standard Time":20261231T200000')[0]).toBe(local('2026-12-31T19:00Z'));
    expect(dates('DTSTART;VALUE=DATE:20261231', 'DTEND;VALUE=DATE:20270102')).toEqual([
      '2026-12-31',
      '2027-01-01',
    ]);
    expect(dates('DTSTART;VALUE=DATE:20261231', 'DTEND;VALUE=DATE:20270101')).toEqual(['2026-12-31', '']);
  });

  it('signale passé, répétition et fuseau inconnu ; écarte les annulés', () => {
    const now = new Date('2026-12-23T12:00Z');
    const read = (...lines: string[]) => readEvents(event('SUMMARY:x', ...lines), now)[0];
    expect(read('DTSTART:20200101T100000Z').past).toBe(true);
    expect(read('DTSTART:20200101T100000Z', 'RRULE:FREQ=WEEKLY')).toMatchObject({
      past: false,
      extras: [{ key: 'repeat', value: 'WEEKLY 1' }],
    });
    expect(read('DTSTART:20200101T100000Z', 'RRULE:FREQ=WEEKLY;UNTIL=20210101').past).toBe(true);
    expect(read('DTSTART;TZID=Mars:20270101T100000')).toMatchObject({
      fields: { start: '2027-01-01T10:00' },
      extras: [{ key: 'zone', value: 'Mars' }],
    });
    expect(read('DTSTART:20270101T100000Z', 'STATUS:CANCELLED')).toBeUndefined();
  });

  it('simplifie une description en HTML', () => {
    const [{ notes }] = readEvents(
      event(
        'DTSTART:20270101T100000Z',
        'DESCRIPTION:Salut &amp\\; <b>toi</b><br><a href="https://a.fr/">Plan</a>',
      ),
    );
    expect(notes).toBe('Salut & toi\n[Plan](https://a.fr/)');
  });

  it('relit ce qu’il écrit, sans inviter personne', () => {
    const make = (id: string, fields: Item['fields']): Item => ({
      id,
      type: 'event',
      title: id,
      fields,
      tags: [],
    });
    const events = [
      make('jour', { start: '2026-12-31', end: '2027-01-01' }),
      make('heure', { start: '2026-07-01T10:00', end: '2026-07-01T11:30' }),
      make('sans date', {}),
    ];
    const text = writeEvents(
      events.map((item) => ({ item, participants: ['Paul'], tags: [] })),
      'Participants',
    );
    expect(text).not.toContain('ATTENDEE');
    expect(readEvents(text).map(({ title, fields: { start, end } }) => [title, start, end])).toEqual([
      ['jour', '2026-12-31', '2027-01-01'],
      ['heure', '2026-07-01T10:00', '2026-07-01T11:30'],
    ]);
  });
});

describe('import des fiches', () => {
  it('relie, ne double rien, et s’annule d’un coup', () => {
    const session = newSession();
    const placeId = addPlace(session, 'Agenda').placeId;
    const contact = { type: 'contact' as const, title: 'Paul', fields: { email: 'Paul@exemple.fr' } };
    const party = {
      type: 'event' as const,
      title: 'Fête',
      fields: { start: '2026-12-31', uid: 'u1' },
      where: 'Salle Verte',
      attendees: ['paul@exemple.fr', 'inconnu@exemple.fr'],
    };
    const again = { ...party, title: 'Fête 2', fields: { start: '2027-01-01', uid: 'u2' } };
    const params = { placeId, placeName: 'Mars', cards: [contact, party, again] };
    const before = session.document;
    expect(value(session.execute('import.cards', params))).toMatchObject({ added: 3, known: 0 });
    const items = Object.values(session.document.items);
    const [paul] = items.filter(({ type }) => type === 'contact');
    const locations = items.filter(({ type }) => type === 'location');
    expect(locations).toHaveLength(1);
    for (const { fields } of items.filter(({ type }) => type === 'event'))
      expect(fields).toMatchObject({ participants: [paul.id], location: [locations[0].id] });

    const places = Object.keys(session.document.places).length;
    expect(value(session.execute('import.cards', params))).toMatchObject({ added: 0, known: 3 });
    expect(Object.keys(session.document.places)).toHaveLength(places); // pas de lieu vide
    session.undo(); // le second import, sans effet, n'a pas fait de pas
    expect(session.document).toEqual(before);
  });

  it('reconnaît une fiche exportée par Home S3W', () => {
    const session = newSession();
    const placeId = session.document.homeId;
    value(
      session.execute('import.cards', { placeId, cards: [{ type: 'contact', title: 'Zoé', fields: {} }] }),
    );
    const [item] = Object.values(session.document.items);
    value(session.execute('item.update', { items: [{ id: item.id, title: 'Zoé L.' }] }));
    const cards = readContacts(writeContacts([{ item, tags: [] }])).map((card) => ({
      ...draft(card),
      type: 'contact' as const,
    }));
    expect(value(session.execute('import.cards', { placeId, cards }))).toMatchObject({ added: 0, known: 1 });
  });
});
