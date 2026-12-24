// Champs communs aux fiches : emplacement, curseur, formes, taille, dimensions, couleur.

import { useMemo, useState } from 'react';
import { DEFAULT_GRID, type Grid, type Id, type Size } from '../../domain/document';
import {
  BLOCK_LIMITS,
  FLOOR_SHAPES,
  GRID_LIMITS,
  knownShape,
  NORMAL_SIZE,
  SIZE_LIMITS,
} from '../../domain/geometry';
import { placesWithin } from '../../domain/placements';
import { placePaths } from '../../domain/trail';
import { shapes as shapeNames, t } from '../../messages/fr';
import { useDoc } from '../../state/document';
import { ShapeIcon } from '../ShapeIcon';

interface LocationProps {
  value: Id;
  onChange: (placeId: Id) => void;
  /** Lieu qu'on range : ni lui ni ce qu'il contient ne peuvent le recevoir. */
  moved?: Id;
}

export function LocationSelect({ value, onChange, moved }: LocationProps) {
  const doc = useDoc();
  const places = useMemo(() => {
    const excluded = moved ? placesWithin(doc, moved) : new Set<Id>();
    return placePaths(doc).filter(({ id }) => !excluded.has(id));
  }, [doc, moved]);
  return (
    <label>
      {t.editor.location}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {places.map(({ id, names }) => (
          <option key={id} value={id}>
            {names.join(' › ') || doc.places[id].name}
          </option>
        ))}
      </select>
    </label>
  );
}

export interface SliderProps {
  label: string;
  value: number;
  range: readonly [min: number, max: number];
  step?: number;
  format: (n: number) => string;
  onChange: (n: number) => void;
}

export function Slider({ label, value, range: [min, max], step = 1, format, onChange }: SliderProps) {
  return (
    <label className="slider">
      <span>{label}</span>
      <output>{format(value)}</output>
      <input
        type="range"
        {...{ min, max, step, value }}
        aria-valuetext={format(value)}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

interface ShapePickerProps {
  label: string;
  shapes: readonly string[];
  value: string;
  onChange: (shape: string) => void;
}

function ShapePicker({ label, shapes, value, onChange }: ShapePickerProps) {
  return (
    <div className="shapes" role="radiogroup" aria-label={label}>
      <span>{label}</span>
      <div className="row">
        {shapes.map((shape) => (
          <button
            key={shape}
            type="button"
            role="radio"
            aria-checked={shape === value}
            className={shape === value ? 'current' : undefined}
            title={shapeNames[shape]}
            aria-label={shapeNames[shape]}
            onClick={() => onChange(shape)}
          >
            <ShapeIcon shape={shape} />
          </button>
        ))}
      </div>
      <output>{shapeNames[value]}</output>
    </div>
  );
}

/** Rangs dans Size, qui suit les axes de la scène : largeur, hauteur, profondeur. */
const SIZE_AXES = [
  [t.editor.width, 0],
  [t.editor.length, 2],
  [t.editor.height, 1],
] as const;

/** Valeurs permises sur chaque axe de Size, et façon de les écrire. */
export interface SizeScale {
  stops: readonly [readonly number[], readonly number[], readonly number[]];
  format: (n: number, axis: number) => string;
}
const range = (min: number, max: number, step: number) =>
  Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => Number((min + i * step).toFixed(2)));

const TIMES = range(SIZE_LIMITS.min, SIZE_LIMITS.max, SIZE_LIMITS.step);
const NORMAL_SCALE: SizeScale = { stops: [TIMES, TIMES, TIMES], format: t.editor.times };

/** Un cube : fin d'abord, par vingtièmes, puis par quarts jusqu'aux dimensions du lieu. */
export function blockScale({ width, depth, levels }: Grid): SizeScale {
  const upTo = (max: number) => [
    ...range(BLOCK_LIMITS.min, 0.25, BLOCK_LIMITS.step),
    ...range(0.5, max, 0.25),
  ];
  return {
    stops: [upTo(width), upTo(levels), upTo(depth)],
    format: (n, axis) => (axis === 1 ? t.editor.blockLevels(n) : t.editor.blockCells(n)),
  };
}

/** Rang de la valeur permise la plus proche. */
const nearestStop = (stops: readonly number[], n: number) =>
  stops.reduce((best, stop, i) => (Math.abs(stop - n) < Math.abs(stops[best] - n) ? i : best), 0);

export interface Form {
  size: Size;
  shape: string;
}

interface ShapeFieldsProps {
  form: Form;
  shapes: readonly string[];
  defaultShape: string;
  scale?: SizeScale;
  onChange: (form: Form) => void;
}

/** Onglet Forme d'une présence : sa forme et sa taille. */
export function ShapeFields({
  form,
  shapes,
  defaultShape,
  scale = NORMAL_SCALE,
  onChange,
}: ShapeFieldsProps) {
  const [keepRatio, setKeepRatio] = useState(false);
  const { size, shape } = form;
  const resize = (axis: number, n: number) => {
    const ratio = n / size[axis];
    const next = size.map((v, i) =>
      i === axis ? n : keepRatio ? scale.stops[i][nearestStop(scale.stops[i], v * ratio)] : v,
    ) as Size;
    onChange({ ...form, size: next });
  };
  return (
    <section className="resize" aria-label={t.editor.tabs.shape}>
      <ShapePicker
        label={t.editor.shape}
        shapes={shapes}
        value={shape}
        onChange={(next) => onChange({ ...form, shape: next })}
      />
      {SIZE_AXES.map(([label, axis]) => (
        <Slider
          key={axis}
          label={label}
          value={nearestStop(scale.stops[axis], size[axis])}
          range={[0, scale.stops[axis].length - 1]}
          format={() => scale.format(size[axis], axis)}
          onChange={(i) => resize(axis, scale.stops[axis][i])}
        />
      ))}
      <label className="zone-toggle">
        <input type="checkbox" checked={keepRatio} onChange={(e) => setKeepRatio(e.target.checked)} />
        {t.editor.keepRatio}
      </label>
      <div className="row">
        <button
          type="button"
          disabled={size.every((n) => n === 1)}
          onClick={() => onChange({ ...form, size: NORMAL_SIZE })}
        >
          {t.editor.normalSize}
        </button>
        <button
          type="button"
          disabled={shape === defaultShape}
          onClick={() => onChange({ ...form, shape: defaultShape })}
        >
          {t.editor.originalShape}
        </button>
      </div>
    </section>
  );
}

const GRID_AXES = [
  ['width', t.editor.width, t.editor.cells],
  ['depth', t.editor.length, t.editor.cells],
  ['levels', t.editor.height, t.editor.levels],
] as const;

/** Onglet Forme d'un lieu : contour de son sol et dimensions. */
export function GridFields({ grid, onChange }: { grid: Grid; onChange: (grid: Grid) => void }) {
  return (
    <section className="resize" aria-label={t.editor.tabs.shape}>
      <ShapePicker
        label={t.editor.floorShape}
        shapes={FLOOR_SHAPES}
        value={knownShape(FLOOR_SHAPES, grid.shape)}
        onChange={(shape) => onChange({ ...grid, shape })}
      />
      {GRID_AXES.map(([key, label, format]) => (
        <Slider
          key={key}
          label={label}
          value={grid[key]}
          range={GRID_LIMITS[key]}
          format={format}
          onChange={(n) => onChange({ ...grid, [key]: n })}
        />
      ))}
      <button
        type="button"
        disabled={GRID_AXES.every(([key]) => grid[key] === DEFAULT_GRID[key])}
        onClick={() => onChange({ ...DEFAULT_GRID, shape: grid.shape })}
      >
        {t.editor.defaultGrid}
      </button>
    </section>
  );
}

const DEFAULT_COLOR = '#5b8def';
const QUICK_COLORS = [
  '#e5484d',
  '#f76b15',
  '#ffc53d',
  '#46a758',
  '#12a594',
  '#0090ff',
  '#6e56cf',
  '#d6409f',
  '#8d8d8d',
  '#1c1c1c',
];

interface ColorFieldProps {
  label: string;
  value: string | undefined;
  /** Couleur proposée quand aucune n'est choisie. */
  fallback?: string;
  onChange: (color: string | undefined) => void;
}

export function ColorField({ label, value, fallback = DEFAULT_COLOR, onChange }: ColorFieldProps) {
  return (
    <>
      <div className="ap-row">
        <label className="check">
          <input
            type="checkbox"
            checked={!!value}
            onChange={(e) => onChange(e.target.checked ? fallback : undefined)}
          />
          {label}
        </label>
        <input
          type="color"
          aria-label={label}
          value={value ?? fallback}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      <span className="swatches" role="group" aria-label={t.editor.quickColors}>
        {QUICK_COLORS.map((color) => (
          <button
            key={color}
            type="button"
            className={'swatch' + (value === color ? ' current' : '')}
            style={{ background: color }}
            aria-label={color}
            aria-pressed={value === color}
            onClick={() => onChange(color)}
          />
        ))}
      </span>
    </>
  );
}
