import { useMemo, useState } from 'react';
import { isHollow, opacityOf } from '../../domain/blocks';
import { t } from '../../messages/fr';
import { getDoc } from '../../state/document';
import { blockScale, Slider } from './controls';
import { useItemForm } from './ItemForms';
import type { Subject } from './presence';
import { Shell, useDirty } from './Shell';

const OPACITY = [0.1, 1] as const;

/** Un cube de décor : nom facultatif, opacité, dimensions en cases. */
export function BlockForm({ subject }: { subject: Subject }) {
  const { placement, placeId } = subject;
  const [opacity, setOpacity] = useState(() => opacityOf(placement && getDoc().items[placement.target.id]));
  const scale = useMemo(() => blockScale(getDoc().places[placeId].grid), [placeId]);
  const form = useItemForm('block', subject, { scale, draft: { opacity } });
  const dirty = useDirty({ ...form.state, opacity });
  return (
    <Shell
      {...form.shell}
      title={form.item && !form.item.title ? t.editor.block : form.shell.title}
      dirty={dirty}
      onSave={() => form.save({ opacity: opacity < 1 ? opacity : null })}
      tabs={{
        main: form.commonFields,
        look: (
          <>
            {form.lookTab}
            <Slider
              label={t.editor.opacity}
              value={opacity}
              range={OPACITY}
              step={0.05}
              format={t.editor.percent}
              onChange={setOpacity}
            />
            <p className="hint">
              {isHollow(opacity, form.presence.size) ? t.editor.blockHollow : t.editor.blockSolid}
            </p>
          </>
        ),
        shape: form.shapeTab,
      }}
    />
  );
}
