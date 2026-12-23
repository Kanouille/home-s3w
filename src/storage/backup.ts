// Fichiers de sauvegarde : un document et ses images, en un seul JSON.

import { usedAssets } from '../domain/assets';
import type { Id, SeuilDocument } from '../domain/document';
import { convertLegacy, isLegacy, type Converted } from '../domain/legacy';
import { sanitize } from '../domain/sanitize';
import { extractPlace } from '../domain/transfer';
import { loadAssets } from './asset-storage';

export interface Backup extends Converted {
  format: 'seuil-backup';
  version: 1;
  /** Un seul lieu, ou tout le document. */
  scope: 'all' | 'place';
}

/** placeId : ne sauvegarder que ce lieu et son contenu. */
export async function createBackup(doc: SeuilDocument, placeId?: Id): Promise<Backup> {
  const document = placeId ? extractPlace(doc, placeId) : doc;
  return {
    format: 'seuil-backup',
    version: 1,
    scope: placeId ? 'place' : 'all',
    document,
    assets: await loadAssets(usedAssets(document)),
  };
}

/** Lit une sauvegarde v1 ou un export de Seuil 0.x. Les images restent à enregistrer (putAssets). */
export function readBackup(text: string): Backup {
  const source = JSON.parse(text);
  if (isLegacy(source)) return readLegacy(source);
  if (source?.format !== 'seuil-backup' || source.version !== 1) throw new Error('unknown-format');
  return {
    format: 'seuil-backup',
    version: 1,
    scope: source.scope === 'place' ? 'place' : 'all',
    document: sanitize(source.document),
    assets: source.assets && typeof source.assets === 'object' ? source.assets : {},
  };
}

/** L'export d'un lieu, en 0.x, était une sauvegarde à un seul groupe : ce groupe devient le lieu. */
function readLegacy(source: { groups: unknown[]; seuil?: { kind?: string } }): Backup {
  const { document, assets } = convertLegacy(source);
  const isPlace = source.seuil?.kind === 'lieu' && source.groups.length === 1;
  const [gateId] = document.places[document.homeId].placementIds;
  return {
    format: 'seuil-backup',
    version: 1,
    scope: isPlace ? 'place' : 'all',
    document: isPlace ? extractPlace(document, document.placements[gateId].target.id) : document,
    assets,
  };
}
