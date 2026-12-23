// Enregistrement du document : chrome.storage dans l'extension, localStorage en développement.

import { usedAssets } from '../domain/assets';
import { emptyDocument, newId, type SeuilDocument } from '../domain/document';
import { convertLegacy, isLegacy } from '../domain/legacy';
import { sanitize } from '../domain/sanitize';
import { collectUnused, putAssets } from './asset-storage';

const KEY = 'seuil-document';
/** Données de Seuil 0.x. Lues une fois pour la conversion, jamais effacées : elles restent un recours. */
const LEGACY_KEY = 'marque-pages';

/** Qui a enregistré : une page ignore l'écho de ses propres enregistrements. */
const WRITER_KEY = 'seuil-writer';
const writer = newId();
let saves = 0;

const area = typeof chrome !== 'undefined' && chrome.storage?.local ? chrome.storage.local : null;

async function read(key: string): Promise<unknown> {
  if (area) return (await area.get(key))[key];
  return JSON.parse(localStorage.getItem(key) ?? 'null');
}

export async function saveDocument(doc: SeuilDocument): Promise<void> {
  if (area) await area.set({ [KEY]: doc, [WRITER_KEY]: `${writer}:${++saves}` });
  else localStorage.setItem(KEY, JSON.stringify(doc));
}

/**
 * Document enregistré, sinon celui de Seuil 0.x converti, sinon un document vide. Un document présent
 * mais illisible lève une erreur : l'ouvrir vide ferait écraser les données au premier changement.
 */
export async function loadDocument(): Promise<SeuilDocument> {
  const stored = await read(KEY);
  if (stored) {
    const doc = sanitize(stored);
    void collectUnused(usedAssets(doc)).catch(() => {}); // simple ménage : sans conséquence s'il échoue
    return doc;
  }
  const legacy = await read(LEGACY_KEY);
  if (!isLegacy(legacy)) {
    // Enregistré aussitôt : la page et la fenêtre du bouton doivent parler du même Accueil.
    const empty = emptyDocument();
    await saveDocument(empty);
    return empty;
  }
  const { document, assets } = convertLegacy(legacy);
  // Les images d'abord : un document enregistré ne doit pas viser une image absente.
  await putAssets(assets);
  await saveDocument(document);
  return document;
}

/** Prévient quand un autre onglet, ou la fenêtre du bouton, enregistre le document. */
export function onDocumentSaved(listener: (doc: SeuilDocument) => void): () => void {
  if (!area) return () => {};
  const handle = (changes: Record<string, chrome.storage.StorageChange>) => {
    if (!changes[KEY]?.newValue || String(changes[WRITER_KEY]?.newValue).startsWith(writer)) return;
    listener(sanitize(changes[KEY].newValue));
  };
  area.onChanged.addListener(handle);
  return () => area.onChanged.removeListener(handle);
}
