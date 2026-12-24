// Session : le document ouvert, son historique, et l'exécution des commandes.
// Les états successifs partagent tout ce qui n'a pas changé (immer) : un pas d'annulation ne coûte
// que ce qu'il modifie.

import { produce, setAutoFreeze } from 'immer';
import type { Cell, Id, SeuilDocument } from '../domain/document';
import { bodiesIn, growToFit, overflowOf, placeFloor } from '../domain/layout';
import { graft } from '../domain/transfer';
import { attach } from '../domain/placements';
import { readCell, settle, shownLayout } from './arrange';
import { commands, type CommandName, type ParamsOf, type ValueOf } from './index';
import { Refusal, refuse, type Command, type RefusalCode } from './command';
import { InvalidParams } from './schema';

// Un document partagé par l'historique ne doit jamais être modifié hors d'une commande.
setAutoFreeze(true);

export type Author = 'user' | 'agent' | 'external';

export interface Step {
  before: SeuilDocument;
  author: Author;
  /** Commandes exécutées dans ce pas, ou nature du remplacement (« import », « external »…). */
  labels: string[];
}

export type Result<V> = { ok: true; value: V } | { ok: false; code: RefusalCode; subject?: string };

export interface Call {
  name: string;
  params: unknown;
}

const HISTORY_LIMIT = 100;

export class Session {
  private past: Step[] = [];
  private future: Step[] = [];
  private listeners = new Set<(doc: SeuilDocument, origin: Author) => void>();
  /** Pas en cours de transaction : ses commandes s'y ajoutent au lieu d'en ouvrir un chacune. */
  private open: Step | null = null;

  constructor(private current: SeuilDocument) {}

  get document(): SeuilDocument {
    return this.current;
  }

  get nextUndo(): Step | undefined {
    return this.past[this.past.length - 1];
  }

  get nextRedo(): Step | undefined {
    return this.future[this.future.length - 1];
  }

  /** origin : « external » quand le changement vient du stockage (il n'est pas à enregistrer de nouveau). */
  subscribe(listener: (doc: SeuilDocument, origin: Author) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  execute<N extends CommandName>(name: N, params: ParamsOf<N>, author: Author = 'user'): Result<ValueOf<N>> {
    return this.attempt(author, () => this.run(name, params) as ValueOf<N>);
  }

  /**
   * Plusieurs commandes en un seul pas d'annulation, toutes ou aucune. Les noms et les paramètres
   * peuvent venir de l'extérieur (agent) : tout est vérifié à l'exécution.
   */
  executeAll(calls: readonly Call[], author: Author = 'user'): Result<unknown[]> {
    return this.attempt(author, () => calls.map(({ name, params }) => this.run(name, params)));
  }

  /** Comme executeAll, quand une commande a besoin du résultat d'une autre (créer un lieu, puis le remplir). */
  transact<V>(
    work: (run: <N extends CommandName>(name: N, params: ParamsOf<N>) => ValueOf<N>) => V,
    author: Author = 'user',
  ): Result<V> {
    return this.attempt(author, () =>
      work(<N extends CommandName>(name: N, params: ParamsOf<N>) => this.run(name, params) as ValueOf<N>),
    );
  }

  /** Ajoute un document comme nouveau lieu de parentId. Renvoie l'identifiant du lieu. */
  importPlace(
    source: SeuilDocument,
    parentId: Id,
    name = source.places[source.homeId].name,
    at?: Cell,
  ): Result<Id> {
    return this.attempt('user', () => {
      if (!Object.hasOwn(this.current.places, parentId)) refuse('not-found', parentId);
      let placeId = '';
      this.advance(
        'import',
        produce(this.current, (doc) => {
          placeId = graft(doc, source);
          doc.places[placeId].name = name;
          const shown = at && shownLayout(doc, parentId);
          const gate = attach(doc, parentId, { target: { kind: 'place', id: placeId }, kind: 'instance' });
          if (at && shown) settle(doc, parentId, new Map([[gate.id, { cell: readCell(at) }]]), shown);
        }),
        true,
      );
      return placeId;
    });
  }

  /** Remplace tout le document : restauration, ou modification faite dans un autre onglet. */
  replace(doc: SeuilDocument, label: string, author: Author = 'user'): void {
    this.attempt(author, () => this.advance(label, doc, false));
  }

  undo(): Step | null {
    return this.travel(this.past, this.future);
  }

  redo(): Step | null {
    return this.travel(this.future, this.past);
  }

  private travel(from: Step[], to: Step[]): Step | null {
    const step = from.pop();
    if (!step) return null;
    to.push({ ...step, before: this.current });
    this.current = step.before;
    this.notify('user');
    return step;
  }

  private attempt<V>(author: Author, work: () => V): Result<V> {
    if (this.open) throw new Error('Une commande ne peut pas en lancer une autre');
    const step: Step = { before: this.current, author, labels: [] };
    this.open = step;
    let result: Result<V>;
    try {
      result = { ok: true, value: work() };
    } catch (error) {
      // Refus ou panne : rien n'est gardé, pas même les commandes précédentes de la transaction.
      this.current = step.before;
      if (error instanceof Refusal) result = { ok: false, code: error.code, subject: error.subject };
      else if (error instanceof InvalidParams)
        result = { ok: false, code: 'invalid-params', subject: error.message };
      else throw error;
    } finally {
      this.open = null;
    }
    if (this.current !== step.before) {
      this.past = [...this.past, step].slice(-HISTORY_LIMIT);
      this.future = [];
      this.notify(author);
    }
    return result;
  }

  private run(name: string, params: unknown): unknown {
    if (!Object.hasOwn(commands, name)) refuse('unknown-command', name);
    const command = commands[name as CommandName] as Command<unknown, unknown>;
    const parsed = command.params.parse(params, '');
    let value: unknown;
    const next = produce(this.current, (doc) => {
      value = command.run(doc, parsed);
    });
    this.advance(name, next, command.growsPlaces !== false);
    return value;
  }

  private advance(label: string, next: SeuilDocument, grows: boolean): void {
    if (next === this.current) return;
    this.current = grows ? growFullPlaces(this.current, next) : next;
    this.open?.labels.push(label);
  }

  private notify(origin: Author) {
    for (const listener of this.listeners) listener(this.current, origin);
  }
}

/** Un lieu qui déborde plus qu'avant s'agrandit jusqu'à ce que tout tienne. Il ne rétrécit jamais. */
function growFullPlaces(before: SeuilDocument, after: SeuilDocument): SeuilDocument {
  const touched = new Set<Id>();
  for (const [id, placement] of Object.entries(after.placements)) {
    if (before.placements[id] !== placement) touched.add(placement.placeId);
  }
  if (!touched.size) return after;
  return produce(after, (doc) => {
    for (const id of touched) {
      const place = after.places[id];
      const bodies = bodiesIn(after, id);
      const count = overflowOf(bodies, placeFloor(after, place)).count;
      if (!count) continue;
      const former = before.places[id];
      const tolerated = former ? overflowOf(bodiesIn(before, id), placeFloor(before, former)).count : 0;
      if (count <= tolerated) continue;
      doc.places[id].grid = growToFit(
        bodies,
        place.grid,
        (grid) => placeFloor(after, place, grid),
        tolerated,
      );
    }
  });
}
