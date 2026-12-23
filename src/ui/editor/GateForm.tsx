import { useState } from 'react';
import { FRAME_SHAPES, type FrameShape } from '../../domain/geometry';
import { MAX_TITLE } from '../../domain/item-types';
import { t } from '../../messages/fr';
import { call, saveObject, transact } from '../../state/actions';
import { useDoc } from '../../state/document';
import { saveTags } from '../../state/tags';
import { Appearance } from './Appearance';
import { LocationSelect } from './controls';
import { describeContent, removalOf, SharedNotice, usePresence, type Subject } from './presence';
import { Shell, showTab, useDirty } from './Shell';

/** Une porte, et le lieu auquel elle mène ; sans présence, un nouveau lieu. */
export function GateForm({ subject }: { subject: Subject }) {
  const { placement } = subject;
  const doc = useDoc();
  const place = placement && doc.places[placement.target.id];
  const presence = usePresence(subject, place, FRAME_SHAPES, 'arch');
  const [name, setName] = useState(place?.name ?? '');
  const [invalid, setInvalid] = useState(false);
  const dirty = useDirty({ ...presence.state, name });

  function save(): boolean {
    if (!name.trim()) {
      setInvalid(true);
      showTab('main');
      return false;
    }
    if (place) {
      const rename = name.trim() === place.name ? [] : [call('place.rename', { id: place.id, name })];
      const calls = [...rename, ...presence.changes()];
      return saveObject(calls, { kind: 'place', id: place.id }, presence.initialTags, presence.tags);
    }
    const { shape, ...creation } = presence.creation();
    return !!transact((execute) => {
      const created = execute('place.create', {
        parentId: presence.location,
        at: presence.cell,
        name,
        ...creation,
        shape: shape as FrameShape | undefined,
      });
      saveTags(execute, [{ kind: 'place', id: created.placeId }], [], presence.tags);
      return created;
    });
  }

  return (
    <Shell
      title={place ? t.editor.gateTitle(place.name) : t.editor.newPlace}
      dirty={dirty}
      onSave={save}
      remove={placement && removalOf(placement)}
      tabs={{
        main: (
          <>
            <label>
              {t.editor.name}
              <input
                value={name}
                maxLength={MAX_TITLE}
                aria-invalid={invalid || undefined}
                autoComplete="off"
                autoFocus
                onChange={(e) => {
                  setName(e.target.value);
                  setInvalid(false);
                }}
              />
            </label>
            {presence.tagField}
            <LocationSelect
              value={presence.location}
              onChange={presence.setLocation}
              moved={placement?.kind === 'instance' ? place?.id : undefined}
            />
            {place && <p className="muted">{t.editor.contains(describeContent(place.id))}</p>}
            {placement && <SharedNotice placement={placement} />}
          </>
        ),
        look: <Appearance image="gate" value={presence.style} onChange={presence.setStyle} />,
        shape: presence.shapeTab,
      }}
    />
  );
}
