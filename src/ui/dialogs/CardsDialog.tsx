import { useState, type FormEvent } from 'react';
import type { ReadCard } from '../../domain/exchange/card';
import { t } from '../../messages/fr';
import { storePlace } from '../../state/actions';
import { getDoc } from '../../state/document';
import { importCards } from '../../state/exchange';
import { closeDialog, Modal } from './Modal';

/** Ce que contient un fichier de contacts ou d'agenda, avant de l'ajouter. */
export function CardsDialog({ cards, name }: { cards: ReadCard[]; name: string }) {
  const contacts = cards.filter(({ type }) => type === 'contact');
  const events = cards.filter(({ type }) => type === 'event');
  const coming = events.filter(({ past }) => !past);
  const repeated = events.filter(({ extras }) => extras.some(({ key }) => key === 'repeat'));
  const canChoose = coming.length > 0 && coming.length < events.length;
  const [onlyComing, setOnlyComing] = useState(canChoose);
  const [busy, setBusy] = useState(false);
  const chosen = [...contacts, ...(onlyComing ? coming : events)];
  const here = getDoc().places[storePlace()].name;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    if (await importCards(chosen, name)) closeDialog();
    else setBusy(false);
  }

  return (
    <Modal>
      <form onSubmit={(e) => void submit(e)}>
        <h2>{t.exchange.title}</h2>
        <p>{t.exchange.found(contacts.length, events.length)}</p>
        {canChoose && (
          <label className="check">
            <input type="checkbox" checked={onlyComing} onChange={(e) => setOnlyComing(e.target.checked)} />
            {t.exchange.onlyComing(coming.length, events.length)}
          </label>
        )}
        <p className="hint">
          {chosen.length > 1 ? t.exchange.intoPlace(name || t.exchange.title, here) : t.exchange.into(here)}{' '}
          {t.exchange.noDouble}
        </p>
        {repeated.length > 0 && <p className="hint">{t.exchange.repeated(repeated.length)}</p>}
        <menu>
          <span className="spacer" />
          <button type="button" onClick={closeDialog}>
            {t.common.cancel}
          </button>
          <button type="submit" className="primary" disabled={busy}>
            {busy ? t.exchange.busy : t.common.import}
          </button>
        </menu>
      </form>
    </Modal>
  );
}
