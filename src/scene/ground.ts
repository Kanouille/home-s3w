// Le sol et les cubes du lieu affiché, lus hors du rendu : souris et marche.

import { blocksIn } from '../domain/blocks';
import type { Id, SeuilDocument } from '../domain/document';
import { placeFloor } from '../domain/layout';
import type { Ground } from '../domain/navigation';
import { getView } from '../state/document';
import { herePlace } from '../state/ui';

let last: { doc: SeuilDocument; placeId: Id; ground: Ground } | null = null;

/** Calculé une fois par état du document : la marche le demande à chaque image. */
export function groundOf(placeId: Id): Ground {
  const doc = getView();
  if (last?.doc !== doc || last.placeId !== placeId) {
    const floor = placeFloor(doc, doc.places[placeId]);
    last = { doc, placeId, ground: { floor, blocks: blocksIn(doc, placeId, floor) } };
  }
  return last.ground;
}
export const hereGround = () => groundOf(herePlace());
