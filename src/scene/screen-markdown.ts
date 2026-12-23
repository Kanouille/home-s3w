// Markdown dessiné sur l'écran d'une note : titres, listes, cases, styles. Ce qui dépasse est coupé.

import type { Block, Span } from '../domain/markdown';

export interface Ink {
  text: string;
  muted: string;
  accent: string;
  /** Fond du code. */
  tint: string;
}

const HEADING_SIZES = [44, 38, 34];
const TEXT_SIZE = 30;
const INDENT = 34;

function fontOf({ bold, italic, code }: Partial<Span>, size: number, heading: boolean) {
  const family = code ? 'ui-monospace, monospace' : 'system-ui, sans-serif';
  return `${italic ? 'italic ' : ''}${bold || heading ? 700 : 400} ${code ? size * 0.9 : size}px ${family}`;
}

/** Mots et espaces, chacun avec son style : on ne coupe une ligne qu'entre deux mots. */
const wordsOf = (spans: Span[]) =>
  spans.flatMap((span) => (span.text.match(/\n|[^\S\n]+|\S+/g) ?? []).map((text) => ({ ...span, text })));

/** Dessine les blocs entre top et bottom, dans la largeur donnée. */
export function drawBlocks(
  g: CanvasRenderingContext2D,
  blocks: Block[],
  { left, top, right, bottom }: { left: number; top: number; right: number; bottom: number },
  ink: Ink,
): void {
  g.textBaseline = 'middle';
  let y = top;
  for (const [i, block] of blocks.entries()) {
    const { kind, level, marker, checked, spans } = block;
    const isHeading = kind === 'heading';
    const size = isHeading ? (HEADING_SIZES[level - 1] ?? TEXT_SIZE) : TEXT_SIZE;
    const height = size * 1.32;
    const inList = !isHeading && level > 0;
    if (i && !(inList && blocks[i - 1].level > 0)) y += isHeading ? 16 : 10;
    if (y + height > bottom) return;
    if (kind === 'rule') {
      g.fillStyle = ink.muted;
      g.globalAlpha = 0.4;
      g.fillRect(left, y + 8, right - left, 2);
      g.globalAlpha = 1;
      y += 18;
      continue;
    }
    const start = left + (inList ? level * INDENT : kind === 'text' ? 0 : isHeading ? 0 : 20);
    const mid = () => y + height / 2;
    if (checked !== undefined) {
      const x = start - 28;
      g.strokeStyle = g.fillStyle = checked ? ink.accent : ink.muted;
      g.lineWidth = 3;
      g.beginPath();
      g.roundRect(x, mid() - 11, 20, 20, 4);
      if (checked) g.fill();
      g.stroke();
      if (checked) {
        g.strokeStyle = '#ffffff';
        g.beginPath();
        g.moveTo(x + 4, mid() - 1);
        g.lineTo(x + 8.5, mid() + 4);
        g.lineTo(x + 16, mid() - 6);
        g.stroke();
      }
    } else if (marker) {
      g.fillStyle = ink.accent;
      g.font = fontOf({ bold: true }, size, false);
      g.textAlign = 'right';
      g.fillText(marker, start - 10, mid());
      g.textAlign = 'start';
    }
    let x = start;
    const beside = () => {
      if (kind !== 'quote' && kind !== 'code') return;
      g.fillStyle = kind === 'code' ? ink.tint : ink.accent;
      if (kind === 'code') g.fillRect(left, y, right - left, height);
      else g.fillRect(left, y + 3, 5, height - 6);
    };
    beside();
    /** Passe à la ligne ; faux s'il n'y a plus de place. */
    const newLine = () => {
      y += height;
      x = start;
      if (y + height > bottom) return false;
      beside();
      return true;
    };
    for (const word of wordsOf(spans)) {
      if (word.text === '\n') {
        if (!newLine()) return;
        continue;
      }
      g.font = fontOf(word, size, isHeading);
      let { text } = word;
      let width = g.measureText(text).width;
      if (x + width > right && x > start) {
        if (!newLine()) return;
        if (!text.trim()) continue;
      }
      while (x + width > right && text.length > 1) {
        // Un mot plus long qu'une ligne (une adresse) est coupé.
        text = text.slice(0, Math.max(1, Math.floor((text.length * (right - x)) / width) - 1)) + '…';
        width = g.measureText(text).width;
        if (text.length <= 2) break;
      }
      if (word.code && kind !== 'code') {
        g.fillStyle = ink.tint;
        g.fillRect(x, y + 3, width, height - 6);
      }
      g.fillStyle = word.link
        ? ink.accent
        : kind === 'quote' || (checked && !word.link)
          ? ink.muted
          : ink.text;
      g.fillText(text, x, mid());
      if (word.strike || checked) g.fillRect(x, mid(), width, 2);
      x += width;
    }
    y += height;
  }
}
