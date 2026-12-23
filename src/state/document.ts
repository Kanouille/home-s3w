// Le document ouvert, vu de l'interface. Il ne se modifie que par des commandes : voir run (actions.ts).

import { create } from 'zustand';
import { Session } from '../commands/session';
import { emptyDocument, type SeuilDocument } from '../domain/document';
import { withTagPlaces } from '../domain/tag-places';
import { t } from '../messages/fr';

const useCurrent = create<{ doc: SeuilDocument }>(() => ({ doc: emptyDocument() }));

export let session = new Session(useCurrent.getState().doc);

/** Ouvre un document : son historique repart de zéro. */
export function openSession(doc: SeuilDocument): Session {
  session = new Session(doc);
  session.subscribe((next) => useCurrent.setState({ doc: next }));
  useCurrent.setState({ doc });
  return session;
}

export const getDoc = () => session.document;
export const useDoc = () => useCurrent((state) => state.doc);

// Le document et les lieux de tags : ce que montrent la scène et les chemins. Un identifiant de lieu ou de
// présence venu de l'écran se lit ici ; il n'existe pas forcément dans le document.
const viewOf = (doc: SeuilDocument) => withTagPlaces(doc, t.tags.title);
export const getView = () => viewOf(session.document);
export const useView = () => useCurrent((state) => viewOf(state.doc));
