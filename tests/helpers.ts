import { expect } from 'vitest';
import { emptyDocument, type Id } from '../src/domain/document';
import { findProblems } from '../src/domain/integrity';
import { Session, type Result } from '../src/commands/session';

export function value<V>(result: Result<V>): V {
  if (!result.ok) throw new Error(`refus : ${result.code} ${result.subject ?? ''}`);
  return result.value;
}

/** Session vide dont chaque changement est contrôlé : un document incohérent fait échouer le test. */
export function newSession(doc = emptyDocument()): Session {
  const session = new Session(doc);
  session.subscribe((next) => expect(findProblems(next)).toEqual([]));
  return session;
}

export const addPlace = (session: Session, name: string, parentId: Id = session.document.homeId) =>
  value(session.execute('place.create', { parentId, name }));

export function addNote(session: Session, placeId: Id, title: string, at?: [number, number, number]) {
  const { created } = value(
    session.execute('item.create', { placeId, at, items: [{ type: 'note', title, fields: {} }] }),
  );
  return created[0];
}
