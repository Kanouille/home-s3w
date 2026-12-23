// Mise en forme pendant la frappe : le texte reste du markdown, les signes disparaissent là où le
// curseur n'est pas. Ce qui est enregistré est toujours le texte exact.

import { HighlightStyle, syntaxHighlighting, syntaxTree } from '@codemirror/language';
import type { Extension, Range } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view';
import type { SyntaxNode } from '@lezer/common';
import { tags } from '@lezer/highlight';
import { cleanImage, isAssetRef } from '../../domain/assets';
import { normalizeUrl } from '../../domain/urls';

class Bullet extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const dot = document.createElement('span');
    dot.className = 'md-bullet';
    dot.textContent = '•';
    return dot;
  }
}

class Rule extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const line = document.createElement('span');
    line.className = 'md-rule';
    return line;
  }
}

class Checkbox extends WidgetType {
  constructor(private checked: boolean) {
    super();
  }
  eq(other: Checkbox) {
    return other.checked === this.checked;
  }
  toDOM(view: EditorView) {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.className = 'md-task';
    box.checked = this.checked;
    // mousedown : le clic ne doit ni placer le curseur, ni faire réapparaître les signes.
    box.onmousedown = (e) => {
      e.preventDefault();
      const at = view.posAtDOM(box) + 1;
      view.dispatch({ changes: { from: at, to: at + 1, insert: this.checked ? ' ' : 'x' } });
    };
    box.onclick = (e) => e.preventDefault();
    return box;
  }
  ignoreEvent() {
    return true;
  }
}

class Picture extends WidgetType {
  constructor(
    private url: string,
    private alt: string,
  ) {
    super();
  }
  eq(other: Picture) {
    return other.url === this.url && other.alt === this.alt;
  }
  toDOM(view: EditorView) {
    const image = document.createElement('img');
    image.className = 'md-image';
    image.alt = this.alt;
    image.title = this.alt;
    image.referrerPolicy = 'no-referrer';
    image.onload = () => view.requestMeasure();
    image.src = this.url;
    return image;
  }
}

/** Adresse qu'un clic peut ouvrir ; jamais javascript: ni data:. */
function openable(address: string): string | null {
  if (/^(mailto|tel):/i.test(address)) return address;
  if (/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(address)) return 'mailto:' + address;
  const url = /^[a-z][a-z0-9+.-]*:(?!\/\/)/i.test(address) ? null : normalizeUrl(address);
  return url && /^https?:/.test(url) ? url : null;
}

const hidden = Decoration.replace({});
const lineClass = (name: string) => Decoration.line({ class: name });

function decorate(view: EditorView): DecorationSet {
  const { state } = view;
  const { doc } = state;
  const ranges: Range<Decoration>[] = [];
  /** Le curseur touche ce passage : il se montre avec ses signes. Sans le focus, tout est mis en forme. */
  const isEdited = (from: number, to: number) =>
    view.hasFocus && state.selection.ranges.some((r) => r.from <= to && r.to >= from);
  const isLineEdited = (at: number) => {
    const line = doc.lineAt(at);
    return isEdited(line.from, line.to);
  };
  const replace = (from: number, to: number, by = hidden) => {
    // Un remplacement ne peut pas enjamber une fin de ligne.
    if (to > from && to <= doc.lineAt(from).to) ranges.push(by.range(from, to));
  };
  /** Cache un signe de début de ligne, et l'espace qui le suit. */
  const hideMark = ({ from, to }: SyntaxNode) =>
    replace(from, doc.sliceString(to, to + 1) === ' ' ? to + 1 : to);
  const markLines = ({ from, to }: SyntaxNode, name: string) => {
    for (let at = from; at <= to;) {
      const line = doc.lineAt(at);
      ranges.push(lineClass(name).range(line.from));
      at = line.to + 1;
    }
  };
  const link = (node: SyntaxNode, from: number, to: number, address: string) => {
    const url = openable(address);
    if (url && to > from && !isEdited(node.from, node.to))
      ranges.push(
        Decoration.mark({ class: 'md-link', attributes: { 'data-href': url, title: url } }).range(from, to),
      );
  };

  const read = (node: SyntaxNode): boolean | void => {
    const { name, from, to, parent } = node;
    if (/^(ATX|Setext)Heading/.test(name)) return markLines(node, 'md-heading');
    switch (name) {
      case 'HeaderMark':
        return void (isLineEdited(from) || parent?.name.startsWith('Setext') || hideMark(node));
      case 'QuoteMark':
        return void (isLineEdited(from) || hideMark(node));
      case 'Blockquote':
        return markLines(node, 'md-quote');
      case 'FencedCode':
      case 'CodeBlock':
        return markLines(node, 'md-code');
      case 'Table':
        return markLines(node, 'md-table');
      case 'HorizontalRule':
        return void (isLineEdited(from) || replace(from, to, Decoration.replace({ widget: new Rule() })));
      case 'ListMark': {
        if (isLineEdited(from) || parent?.parent?.name !== 'BulletList') return;
        if (parent.getChild('Task')) hideMark(node);
        else replace(from, to, Decoration.replace({ widget: new Bullet() }));
        return;
      }
      case 'TaskMarker': {
        if (isEdited(from, to)) return;
        const checked = /x/i.test(doc.sliceString(from, to));
        return replace(from, to, Decoration.replace({ widget: new Checkbox(checked) }));
      }
      case 'EmphasisMark':
      case 'StrikethroughMark':
      case 'CodeMark':
        if (parent && parent.name !== 'FencedCode' && !isEdited(parent.from, parent.to)) replace(from, to);
        return;
      case 'Escape':
        return void (isEdited(from, to) || replace(from, from + 1));
      case 'Link': {
        const url = node.getChild('URL');
        const [open, close] = node.getChildren('LinkMark');
        if (!url || !close || isEdited(from, to)) return;
        replace(from, open.to);
        replace(close.from, to);
        link(node, open.to, close.from, doc.sliceString(url.from, url.to));
        return;
      }
      case 'URL':
        if (parent?.name !== 'Link' && parent?.name !== 'Image')
          link(node, from, to, doc.sliceString(from, to));
        return;
      case 'LinkMark':
        // Les chevrons de « <https://…> ».
        if (parent?.name === 'Autolink' && !isEdited(parent.from, parent.to)) replace(from, to);
        return;
      case 'Image': {
        const url = node.getChild('URL');
        const image = url && cleanImage(doc.sliceString(url.from, url.to));
        const [open, close] = node.getChildren('LinkMark');
        if (!image || isAssetRef(image) || !close || isEdited(from, to)) return false;
        const alt = doc.sliceString(open.to, close.from);
        replace(from, to, Decoration.replace({ widget: new Picture(image, alt) }));
        return false;
      }
    }
  };
  for (const { from, to } of view.visibleRanges) {
    syntaxTree(state).iterate({ from, to, enter: (ref) => read(ref.node) });
  }
  return Decoration.set(ranges, true);
}

const decorations = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = decorate(view);
    }
    update(update: ViewUpdate) {
      const { docChanged, viewportChanged, selectionSet, focusChanged, startState, state } = update;
      const parsed = syntaxTree(startState) !== syntaxTree(state);
      if (docChanged || viewportChanged || selectionSet || focusChanged || parsed)
        this.decorations = decorate(update.view);
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

/** Un clic sur un lien mis en forme l'ouvre. Pour le modifier : y amener le curseur au clavier. */
const openLinks = EditorView.domEventHandlers({
  mousedown(e) {
    const address = (e.target as Element).closest?.('[data-href]')?.getAttribute('data-href');
    if (!address || e.button !== 0 || e.shiftKey) return false;
    e.preventDefault();
    window.open(address, '_blank', 'noopener');
    return true;
  },
});

const highlight = HighlightStyle.define([
  { tag: tags.heading1, fontSize: '1.6em', fontWeight: '700' },
  { tag: tags.heading2, fontSize: '1.35em', fontWeight: '700' },
  { tag: tags.heading3, fontSize: '1.15em', fontWeight: '700' },
  { tag: tags.heading, fontWeight: '700' },
  { tag: tags.strong, fontWeight: '700' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: tags.monospace, class: 'md-mono' },
  { tag: [tags.processingInstruction, tags.labelName, tags.contentSeparator], color: 'var(--muted)' },
  { tag: [tags.link, tags.url], color: 'var(--accent)' },
]);

export const livePreview: Extension = [decorations, openLinks, syntaxHighlighting(highlight)];
