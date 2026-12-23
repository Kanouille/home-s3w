// Markdown lu pour être montré hors de l'éditeur : titres des notes, écrans de la scène. Le même
// analyseur que celui de l'éditeur (CodeMirror), pour que les deux comprennent la même chose.

import type { SyntaxNode } from '@lezer/common';
import { GFM, parser } from '@lezer/markdown';

export interface Span {
  text: string;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  code?: boolean;
  link?: boolean;
}

export interface Block {
  kind: 'heading' | 'text' | 'quote' | 'code' | 'rule';
  /** Niveau d'un titre, de 1 à 6 ; profondeur d'une liste, 0 hors d'une liste. */
  level: number;
  /** Puce ou numéro. */
  marker?: string;
  /** Case à cocher. */
  checked?: boolean;
  spans: Span[];
}

const markdown = parser.configure(GFM);

/** Signes de mise en forme. */
const SILENT = /Mark$|^TaskMarker$/;
const STYLES: Record<string, Partial<Span>> = {
  Emphasis: { italic: true },
  StrongEmphasis: { bold: true },
  Strikethrough: { strike: true },
  InlineCode: { code: true },
  Link: { link: true },
  Autolink: { link: true },
  URL: { link: true },
};

const childrenOf = (node: SyntaxNode): SyntaxNode[] => {
  const children: SyntaxNode[] = [];
  for (let child = node.firstChild; child; child = child.nextSibling) children.push(child);
  return children;
};

function inline(source: string, node: SyntaxNode, style: Partial<Span> = {}): Span[] {
  const spans: Span[] = [];
  const push = (from: number, to: number) => {
    // Le retrait des lignes suivantes appartient à la liste, pas au texte.
    const text = source.slice(from, to).replace(/\n[ \t]+/g, '\n');
    if (text) spans.push({ ...style, text });
  };
  const isLink = node.name === 'Link' || node.name === 'Image';
  let at = node.from;
  for (const child of childrenOf(node)) {
    push(at, child.from);
    at = child.to;
    // Après son crochet fermant, un lien n'a plus que son adresse et son titre.
    if (isLink && child.name === 'LinkMark' && child.from > node.from + 1) return spans;
    if (SILENT.test(child.name)) continue;
    if (child.name === 'Escape') push(child.from + 1, child.to);
    else if (child.name === 'HardBreak') push(child.to - 1, child.to);
    else spans.push(...inline(source, child, { ...style, ...STYLES[child.name] }));
  }
  push(at, node.to);
  return spans;
}

/** Sans espaces autour : ceux qui suivent un « # » ou une case, par exemple. */
function trimmed(spans: Span[]): Span[] {
  const kept = spans.map((span) => ({ ...span }));
  while (kept.length && !(kept[0].text = kept[0].text.trimStart())) kept.shift();
  while (kept.length && !(kept[kept.length - 1].text = kept[kept.length - 1].text.trimEnd())) kept.pop();
  return kept;
}

interface Context {
  depth: number;
  quote: boolean;
  /** Puce à poser devant le premier paragraphe. */
  marker?: string;
}

function read(source: string, node: SyntaxNode, context: Context, blocks: Block[]): void {
  const { name } = node;
  const add = (block: Partial<Block>) => {
    blocks.push({
      kind: context.quote ? 'quote' : 'text',
      level: context.depth,
      marker: context.marker,
      spans: [],
      ...block,
    });
    context.marker = undefined;
  };
  const heading = /^(?:ATX|Setext)Heading(\d)$/.exec(name);
  if (heading)
    return add({ kind: 'heading', level: Number(heading[1]), spans: trimmed(inline(source, node)) });
  switch (name) {
    case 'Paragraph':
      return add({ spans: trimmed(inline(source, node)) });
    case 'Task': {
      const box = node.getChild('TaskMarker');
      const checked = !!box && /x/i.test(source.slice(box.from, box.to));
      return add({ checked, spans: trimmed(inline(source, node)) });
    }
    case 'TableHeader':
    case 'TableRow': {
      const cells = node.getChildren('TableCell').map((cell) => trimmed(inline(source, cell)));
      const spans = cells.flatMap((cell, i) => (i ? [{ text: ' · ' }, ...cell] : cell));
      return add({ spans: name === 'TableHeader' ? spans.map((span) => ({ ...span, bold: true })) : spans });
    }
    case 'FencedCode':
    case 'CodeBlock': {
      const text = node.getChildren('CodeText').map(({ from, to }) => source.slice(from, to));
      return add({ kind: 'code', spans: [{ text: text.join(''), code: true }] });
    }
    case 'HorizontalRule':
      return add({ kind: 'rule' });
    case 'HTMLBlock': // montré tel quel, jamais interprété
      return add({ spans: [{ text: source.slice(node.from, node.to), code: true }] });
    case 'ListItem': {
      const mark = node.getChild('ListMark');
      const ordered = node.parent?.name === 'OrderedList';
      const marker = ordered && mark ? source.slice(mark.from, mark.to) : '•';
      const inner = { ...context, depth: context.depth + 1, marker };
      return childrenOf(node).forEach((child) => read(source, child, inner, blocks));
    }
    case 'Blockquote':
      return childrenOf(node).forEach((child) => read(source, child, { ...context, quote: true }, blocks));
    case 'Document':
    case 'BulletList':
    case 'OrderedList':
    case 'Table':
      return childrenOf(node).forEach((child) => read(source, child, context, blocks));
  }
}

export function toBlocks(source: string): Block[] {
  const blocks: Block[] = [];
  read(source, markdown.parse(source).topNode, { depth: 0, quote: false }, blocks);
  return blocks;
}

const textOf = ({ spans }: Block) => spans.map(({ text }) => text).join('');

/** Première ligne de texte, sans mise en forme : le titre d'une note qui n'en a pas. */
export function firstLine(source: string): string {
  const block = toBlocks(source.slice(0, 2000)).find((candidate) => textOf(candidate).trim());
  return block ? textOf(block).trim().split('\n')[0] : '';
}
