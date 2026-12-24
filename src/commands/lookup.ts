// Accès aux objets désignés par une commande : refus si l'identifiant ne correspond à rien.

import type { Id, Item, Place, Placement, SeuilDocument, TargetRef, Term } from '../domain/document';
import { targetOf } from '../domain/placements';
import { refuse } from './command';
import { s } from './schema';

const find = <T>(table: Record<Id, T>, id: Id): T =>
  Object.hasOwn(table, id) ? table[id] : refuse('not-found', id);

export const getPlace = (doc: SeuilDocument, id: Id): Place => find(doc.places, id);
export const getItem = (doc: SeuilDocument, id: Id): Item => find(doc.items, id);
export const getTerm = (doc: SeuilDocument, id: Id): Term => find(doc.terms, id);
export const getPlacements = (doc: SeuilDocument, ids: readonly Id[]): Placement[] =>
  [...new Set(ids)].map((id) => find(doc.placements, id));
export const getTargets = (doc: SeuilDocument, targets: readonly TargetRef[]): (Item | Place)[] =>
  targets.map((target) => targetOf(doc, target) ?? refuse('not-found', target.id));

export const placementIds = s.list(s.id('identifiant de présence'));
export const targetRefs = s.list(s.object({ kind: s.oneOf('item', 'place'), id: s.id() }));
export const cell = s.triple('case [colonne, niveau, rangée], entière sauf pour un cube');
export const size = s.triple(
  'largeur, hauteur, profondeur, de 0,25 à 4 (1 : taille normale) ; cube : en cases et en niveaux, dès 0,05',
);
export const mount = s.object({
  offset: s.triple('écart à la case'),
  facing: s.number('côté du cube où il est accroché, en degrés : 0, 90, 180 ou 270'),
});
