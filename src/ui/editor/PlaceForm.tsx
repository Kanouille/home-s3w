import { useState } from 'react';
import { Color, SRGBColorSpace } from 'three';
import type { Call } from '../../commands/session';
import { DECOR_IDS } from '../../decors';
import type { Grid, Id, Look, Mode } from '../../domain/document';
import { NO_DECOR } from '../../domain/geometry';
import { MAX_TITLE } from '../../domain/item-types';
import { resolveLook, type ResolvedLook } from '../../domain/look';
import { instancesOf } from '../../domain/placements';
import { defaultTrail } from '../../domain/trail';
import { decors, t } from '../../messages/fr';
import { call, saveObject } from '../../state/actions';
import { useDoc } from '../../state/document';
import type { TagRef } from '../../state/tags';
import { placeOf, useUi } from '../../state/ui';
import { TagField } from '../TagField';
import { ColorField, GridFields, LocationSelect } from './controls';
import { describeContent, placeRemoval } from './presence';
import { Shell, showTab, useDirty, usePreview } from './Shell';

/** Couleur d'une teinte, telle que la montrent les cadres des portes. */
const hueColor = (hue: number) =>
  '#' + new Color().setHSL(hue / 360, 0.55, 0.5, SRGBColorSpace).getHexString();

const NEUTRAL_HUE = 230;
const MODES: Mode[] = ['light', 'dark'];

interface LookFieldsProps {
  look: Look;
  /** Apparence obtenue avec ces réglages, héritage compris. */
  resolved: ResolvedLook;
  /** Décor du lieu parent ; undefined pour l'Accueil, qui n'hérite de rien. */
  parentDecor: string | null | undefined;
  onChange: (look: Look) => void;
}

function LookFields({ look, resolved, parentDecor, onChange }: LookFieldsProps) {
  const { places } = useDoc();
  const isHome = parentDecor === undefined;
  const decorName = (id: string | null) =>
    id ? (decors[id] ?? t.editor.decorUnknown(id)) : t.editor.decorNone;
  const inheritedFrom = (key: keyof ResolvedLook['from']) => {
    const id = resolved.from[key];
    return id && <p className="muted">{t.editor.inheritedFrom(places[id].name)}</p>;
  };
  /** Un réglage retiré (undefined) est de nouveau hérité. */
  const set = (change: Partial<Look>) => {
    const next = { ...look, ...change };
    for (const key of Object.keys(next) as (keyof Look)[]) if (next[key] === undefined) delete next[key];
    onChange(next);
  };
  const ownColor = look.color ?? (look.hue === undefined ? undefined : hueColor(look.hue));
  const isKnownDecor = !look.decor || look.decor === NO_DECOR || DECOR_IDS.includes(look.decor);

  return (
    <section className="place" aria-label={t.editor.tabs.look}>
      <label className="field">
        <span>{t.editor.decor}</span>
        <select value={look.decor ?? ''} onChange={(e) => set({ decor: e.target.value || undefined })}>
          <option value="">{isHome ? t.editor.decorNone : t.editor.inherited(decorName(parentDecor))}</option>
          {!isHome && <option value={NO_DECOR}>{t.editor.decorNone}</option>}
          {DECOR_IDS.map((id) => (
            <option key={id} value={id}>
              {decorName(id)}
            </option>
          ))}
          {!isKnownDecor && <option value={look.decor}>{decorName(look.decor!)}</option>}
        </select>
      </label>
      {!look.decor && inheritedFrom('decor')}

      <ColorField
        label={t.editor.placeColor}
        value={ownColor}
        fallback={hueColor(resolved.hue ?? NEUTRAL_HUE)}
        onChange={(color) => set({ color, hue: undefined, ...(!color && { tint: undefined }) })}
      />
      {!ownColor &&
        (inheritedFrom('hue') || <p className="muted">{isHome ? t.editor.neutral : t.editor.ownHue}</p>)}
      <label className="zone-toggle" title={t.editor.tintHint}>
        <input
          type="checkbox"
          checked={resolved.tint}
          disabled={!resolved.color}
          onChange={(e) => set({ tint: e.target.checked })}
        />
        {t.editor.tint}
      </label>
      {look.tint === undefined && resolved.color && inheritedFrom('tint')}

      <div className="seg" role="radiogroup" aria-label={t.editor.mode}>
        {[undefined, ...MODES].map((mode) => (
          <button
            key={mode ?? 'none'}
            type="button"
            role="radio"
            aria-checked={look.mode === mode}
            className={look.mode === mode ? 'current' : undefined}
            onClick={() => set({ mode })}
          >
            {t.editor.modes[mode ?? (isHome ? 'system' : 'inherited')]}
          </button>
        ))}
      </div>
      {!look.mode && inheritedFrom('mode')}

      <button type="button" disabled={!Object.keys(look).length} onClick={() => onChange({})}>
        {isHome ? t.editor.defaultLook : t.editor.inheritAll}
      </button>
    </section>
  );
}

const differs = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);

/** Réglages d'un lieu : nom, emplacement, porte de retour, apparence héritée ou propre, sol. */
export function PlaceForm({ id }: { id: Id }) {
  const doc = useDoc();
  const place = doc.places[id];
  const isHome = id === doc.homeId;
  const gateName = isHome ? t.editor.tagsGate : t.editor.returnGate;
  // Le lieu affiché garde le chemin suivi pour y venir : c'est de lui qu'il hérite.
  const shownTrail = useUi((s) => s.trail);
  const trail = placeOf(shownTrail) === id ? shownTrail : defaultTrail(doc, id);
  const parentId = trail[trail.length - 2];
  const instances = instancesOf(doc, { kind: 'place', id });
  const placement = instances.find((p) => p.placeId === parentId) ?? instances[0];

  const [name, setName] = useState(place.name);
  const [invalid, setInvalid] = useState(false);
  const [location, setLocation] = useState(placement?.placeId ?? '');
  const [initialTags] = useState(place.tags);
  const [tags, setTags] = useState<TagRef[]>(initialTags);
  const [look, setLook] = useState<Look>(place.look ?? {});
  const [grid, setGrid] = useState<Grid>(place.grid);
  const [resetReturn, setResetReturn] = useState(false);
  const dirty = useDirty({ name, tags, location, look, grid, resetReturn });
  usePreview({ look: { placeId: id, look }, grid: { placeId: id, grid } });

  function save(): boolean {
    if (!name.trim()) {
      setInvalid(true);
      showTab('main');
      return false;
    }
    const calls: Call[] = [];
    if (name.trim() !== place.name) calls.push(call('place.rename', { id, name }));
    if (differs(look, place.look ?? {})) calls.push(call('place.setLook', { id, look }));
    if (differs(grid, place.grid)) calls.push(call('place.setGrid', { id, grid }));
    if (resetReturn) calls.push(call('place.setReturn', { id, at: null, angle: null }));
    if (placement && location !== placement.placeId)
      calls.push(call('placement.move', { ids: [placement.id], placeId: location }));
    return saveObject(calls, { kind: 'place', id }, initialTags, tags);
  }

  return (
    <Shell
      title={t.editor.placeTitle(place.name)}
      dirty={dirty}
      onSave={save}
      remove={isHome ? undefined : placeRemoval(id)}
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
                onChange={(e) => {
                  setName(e.target.value);
                  setInvalid(false);
                }}
              />
            </label>
            <TagField value={tags} onChange={setTags} />
            {!isHome && <LocationSelect value={location} onChange={setLocation} moved={id} />}
            <p className="muted">{t.editor.contains(describeContent(id))}</p>
            <section className="resize" aria-label={gateName}>
              <h3>{gateName}</h3>
              <p className="muted">{t.editor.returnGateHint}</p>
              <label className="zone-toggle">
                <input
                  type="checkbox"
                  checked={resetReturn}
                  disabled={!place.returnCell && place.returnAngle === undefined}
                  onChange={(e) => setResetReturn(e.target.checked)}
                />
                {t.editor.returnGateReset}
              </label>
            </section>
          </>
        ),
        look: (
          <LookFields
            look={look}
            resolved={resolveLook(doc, trail, { placeId: id, look })}
            parentDecor={isHome ? undefined : resolveLook(doc, trail.slice(0, -1)).decor}
            onChange={setLook}
          />
        ),
        shape: <GridFields grid={grid} onChange={setGrid} />,
      }}
    />
  );
}
