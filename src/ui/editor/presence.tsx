// Ce que les fiches d'éléments et de portes ont en commun : elles portent sur une présence (emplacement,
// forme, taille) et sur l'objet présent (couleur, image), partagé par tous ses alias.

import { useState } from 'react';
import type { Call } from '../../commands/session';
import type { Cell, Id, Item, Place, Placement, Size } from '../../domain/document';
import { NORMAL_SIZE, type FrameShape, type ItemShape } from '../../domain/geometry';
import { instancesOf } from '../../domain/placements';
import { t } from '../../messages/fr';
import { call, contentCount, deleteEverywhere, elsewhere, removePlacement } from '../../state/actions';
import { getDoc, useDoc } from '../../state/document';
import type { TagRef } from '../../state/tags';
import type { Draft, Style } from '../../state/ui';
import { TagField } from '../TagField';
import { ShapeFields, type Form, type SizeScale } from './controls';
import { usePreview } from './Shell';

export type AnyShape = ItemShape | FrameShape;

/** Où l'on crée, ou quelle présence on modifie. */
export interface Subject {
  placement?: Placement;
  placeId: Id;
  /** Case visée pour une création. */
  at?: Cell;
  /** Tags déjà posés sur ce qu'on crée. */
  tags?: Id[];
}

export interface PresenceOptions {
  /** Dimensions permises, si elles ne se comptent pas en tailles normales. */
  scale?: SizeScale;
  /** Autres réglages à montrer dans la scène avant d'enregistrer. */
  draft?: Draft;
}

export function usePresence(
  { placement, placeId, at, tags: given }: Subject,
  object: Item | Place | undefined,
  shapes: readonly string[],
  defaultShape: string,
  { scale, draft }: PresenceOptions = {},
) {
  const [location, setLocation] = useState(placeId);
  const [style, setStyle] = useState<Style>({ color: object?.color, image: object?.image });
  const [initial] = useState<Form>(() => ({
    size: placement?.size ?? NORMAL_SIZE,
    shape: shapes.includes(placement?.shape ?? '') ? placement!.shape! : defaultShape,
  }));
  const [form, setForm] = useState(initial);
  const [initialTags] = useState<Id[]>(object?.tags ?? given ?? []);
  const [tags, setTags] = useState<TagRef[]>(initialTags);
  usePreview(placement ? { ...form, ...draft, style } : null);

  return {
    location,
    setLocation,
    style,
    setStyle,
    /** Ce qui rend la fiche « modifiée ». */
    state: { location, style, form, tags },
    initialTags,
    tags,
    tagField: <TagField value={tags} onChange={setTags} />,
    size: form.size,
    shapeTab: <ShapeFields {...{ form, shapes, defaultShape, scale }} onChange={setForm} />,
    /** Paramètres communs à la création d'un élément et d'un lieu. */
    creation: () => ({
      ...style,
      size: [...form.size] as Size, // ramenée aux bornes par la commande
      shape: form.shape === defaultShape ? undefined : (form.shape as AnyShape),
    }),
    /** Case visée, tant que l'emplacement n'a pas été changé. */
    cell: location === placeId ? at : undefined,
    /** Commandes qui enregistrent ce qui a changé sur une présence existante. */
    changes(): Call[] {
      if (!placement || !object) return [];
      const ids = [placement.id];
      const calls: Call[] = [];
      if (style.color !== object.color || style.image !== object.image) {
        const { color = null, image = null } = style;
        calls.push(call('object.style', { targets: [placement.target], color, image }));
      }
      if (form.size.some((n, i) => n !== initial.size[i]))
        calls.push(call('placement.resize', { ids, size: [...form.size] }));
      if (form.shape !== initial.shape) {
        const shape = form.shape === defaultShape ? null : (form.shape as AnyShape);
        calls.push(call('placement.reshape', { ids, shape }));
      }
      if (location !== placeId) calls.push(call('placement.move', { ids, placeId: location }));
      return calls;
    },
  };
}

/** Rappelle qu'on modifie un objet présent ailleurs aussi, ou l'original d'un raccourci. */
export function SharedNotice({ placement }: { placement: Placement }) {
  const doc = useDoc();
  if (placement.kind === 'shortcut') {
    const original = instancesOf(doc, placement.target)[0];
    return original ? <p className="hint">{t.editor.shortcutOf(doc.places[original.placeId].name)}</p> : null;
  }
  const others = new Set(elsewhere(placement).map(({ placeId }) => doc.places[placeId].name));
  return others.size ? <p className="hint">{t.editor.alsoIn([...others].join(', '))}</p> : null;
}

/** « 12 éléments · 3 lieux » d'un lieu, à toute profondeur. */
export function describeContent(placeId: Id): string {
  const count = contentCount(placeId);
  return count ? t.common.elements(count) : '';
}

/** Bouton de suppression d'une fiche. Un objet présent ailleurs est seulement retiré d'ici. */
export function removalOf(placement: Placement) {
  const run = () => removePlacement(placement.id);
  if (placement.kind === 'shortcut') return { label: t.actions.removeShortcut, run };
  if (elsewhere(placement).length) return { label: t.actions.removeHere, run };
  const content = placement.target.kind === 'place' ? describeContent(placement.target.id) : '';
  return { confirm: content ? t.editor.deleteContent(content) : undefined, run };
}

/** Suppression d'un lieu depuis ses réglages : partout où il est présent. */
export function placeRemoval(placeId: Id) {
  const placement = instancesOf(getDoc(), { kind: 'place', id: placeId })[0];
  if (!placement) return undefined;
  const content = describeContent(placeId);
  return {
    label: elsewhere(placement).length ? t.actions.deleteEverywhere : undefined,
    confirm: content ? t.editor.deleteContent(content) : undefined,
    run: () => deleteEverywhere(placement),
  };
}
