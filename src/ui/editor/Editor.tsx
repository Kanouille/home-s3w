import type { ComponentType } from 'react';
import { typeOf } from '../../domain/item-types';
import { useDoc } from '../../state/document';
import { useUi, type Panel } from '../../state/ui';
import { BlockForm } from './BlockForm';
import { CardForm } from './CardForm';
import { GateForm } from './GateForm';
import { EmbedForm, FeedForm, LinkForm } from './ItemForms';
import { PhotoForm } from './PhotoForm';
import { PlaceForm } from './PlaceForm';
import type { Subject } from './presence';

const ITEM_FORMS: Record<string, ComponentType<{ subject: Subject }>> = {
  link: LinkForm,
  photo: PhotoForm,
  feed: FeedForm,
  embed: EmbedForm,
  block: BlockForm,
};

/** Un type sans formulaire à lui en a un d'après ses champs. Type inconnu : rien à modifier. */
function ItemForm({ type, subject }: { type: string; subject: Subject }) {
  const Form = ITEM_FORMS[type];
  if (Form) return <Form subject={subject} />;
  return typeOf(type) ? <CardForm type={type} subject={subject} /> : null;
}

function PanelForm({ panel }: { panel: Panel }) {
  const doc = useDoc();
  if (panel.kind === 'place') return doc.places[panel.id] ? <PlaceForm id={panel.id} /> : null;
  if (panel.kind === 'new-place')
    return <GateForm subject={{ placeId: panel.parentId, at: panel.at, tags: panel.tags }} />;
  if (panel.kind === 'new-item') {
    const subject = { placeId: panel.placeId, at: panel.at, tags: panel.tags };
    return <ItemForm type={panel.type} subject={subject} />;
  }
  const placement = doc.placements[panel.id];
  if (!placement) return null;
  const subject = { placement, placeId: placement.placeId };
  if (placement.target.kind === 'place')
    return doc.places[placement.target.id] ? <GateForm subject={subject} /> : null;
  const item = doc.items[placement.target.id];
  return item ? <ItemForm type={item.type} subject={subject} /> : null;
}

/** Volet de modification, à gauche. Un volet ouvert à la place d'un autre repart de zéro (key). */
export function Editor() {
  const panel = useUi((s) => s.panel);
  return panel && <PanelForm key={JSON.stringify(panel)} panel={panel} />;
}
