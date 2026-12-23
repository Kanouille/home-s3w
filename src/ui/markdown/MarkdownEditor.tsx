// Éditeur des notes. Chargé seulement à l'ouverture d'une fiche : la page d'accueil n'attend pas CodeMirror.

import { defaultKeymap, history, historyKeymap, indentLess, indentMore } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { syntaxTree } from '@codemirror/language';
import { Compartment, EditorSelection, EditorState } from '@codemirror/state';
import { drawSelection, EditorView, keymap, placeholder as placeholderText } from '@codemirror/view';
import { useEffect, useRef } from 'react';
import { t } from '../../messages/fr';
import { Icon, type IconName } from '../Icon';
import { livePreview } from './live-preview';

/** Entoure la sélection de signes, ou les retire s'ils y sont déjà. */
const wrap = (mark: string) => (view: EditorView) => {
  view.dispatch(
    view.state.changeByRange(({ from, to }) => {
      const { doc } = view.state;
      const n = mark.length;
      const isWrapped = doc.sliceString(from - n, from) === mark && doc.sliceString(to, to + n) === mark;
      if (isWrapped)
        return {
          changes: [
            { from: from - n, to: from },
            { from: to, to: to + n },
          ],
          range: EditorSelection.range(from - n, to - n),
        };
      return {
        changes: [
          { from, insert: mark },
          { from: to, insert: mark },
        ],
        range: EditorSelection.range(from + n, to + n),
      };
    }),
  );
  view.focus();
  return true;
};

const PREFIX = /^(\s*)(#{1,6} |[-*+] \[[ xX]\] |[-*+] |\d+[.)] |> )?/;

/** Donne ce début aux lignes choisies, à la place de celui qu'elles ont ; le retire si toutes l'ont déjà. */
const prefix = (mark: string) => (view: EditorView) => {
  const { state } = view;
  const { from, to } = state.selection.main;
  const lines = [];
  for (let at = from; at <= to;) {
    const line = state.doc.lineAt(at);
    lines.push(line);
    at = line.to + 1;
  }
  const has = lines.every(({ text }) => PREFIX.exec(text)?.[2] === mark);
  view.dispatch({
    changes: lines.map((line) => {
      const [, indent, old = ''] = PREFIX.exec(line.text)!;
      const start = line.from + indent.length;
      return { from: start, to: start + old.length, insert: has ? '' : mark };
    }),
  });
  view.focus();
  return true;
};

function insertLink(view: EditorView) {
  const { from, to } = view.state.selection.main;
  const text = view.state.sliceDoc(from, to);
  const isUrl = /^https?:\/\/\S+$/.test(text);
  const [label, url] = isUrl ? ['', text] : [text, 'https://'];
  const insert = `[${label}](${url})`;
  // Le curseur va là où il reste à écrire.
  const selection = isUrl
    ? EditorSelection.cursor(from + 1)
    : EditorSelection.range(from + label.length + 3, from + insert.length - 1);
  view.dispatch({ changes: { from, to, insert }, selection });
  view.focus();
  return true;
}

/** Dans une liste, Tab décale l'élément ; ailleurs, il garde son rôle : passer au champ suivant. */
const inList = (command: (view: EditorView) => boolean) => (view: EditorView) => {
  for (
    let node = syntaxTree(view.state).resolveInner(view.state.selection.main.head, -1);
    ;
    node = node.parent!
  ) {
    if (node.name === 'ListItem') return command(view);
    if (!node.parent) return false;
  }
};

const TOOLS: [label: string, icon: IconName, run: (view: EditorView) => boolean][] = [
  [t.card.tools.heading, 'heading', prefix('## ')],
  [t.card.tools.bold, 'bold', wrap('**')],
  [t.card.tools.italic, 'italic', wrap('*')],
  [t.card.tools.list, 'list', prefix('- ')],
  [t.card.tools.task, 'task', prefix('- [ ] ')],
  [t.card.tools.quote, 'quote', prefix('> ')],
  [t.card.tools.link, 'link', insertLink],
];

const base = [
  history(),
  drawSelection(),
  EditorView.lineWrapping,
  EditorState.allowMultipleSelections.of(true),
  markdown({ base: markdownLanguage, completeHTMLTags: false }),
  keymap.of([
    { key: 'Mod-b', run: wrap('**') },
    { key: 'Mod-i', run: wrap('*') },
    { key: 'Tab', run: inList(indentMore), shift: inList(indentLess) },
    ...defaultKeymap,
    ...historyKeymap,
  ]),
  EditorView.contentAttributes.of({ 'aria-label': t.card.notes, spellcheck: 'true' }),
];

interface Props {
  value: string;
  onChange: (value: string) => void;
  /** Texte brut : aucune mise en forme. */
  raw: boolean;
  placeholder: string;
  autoFocus?: boolean;
}

export default function MarkdownEditor({ value, onChange, raw, placeholder, autoFocus }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView | null>(null);
  const changed = useRef(onChange);
  changed.current = onChange;
  const display = useRef(new Compartment()).current;

  useEffect(() => {
    const view = new EditorView({
      parent: box.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          base,
          placeholderText(placeholder),
          display.of(raw ? [] : livePreview),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) changed.current(update.state.doc.toString());
          }),
        ],
      }),
    });
    editor.current = view;
    if (autoFocus) view.focus();
    return () => view.destroy();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    editor.current?.dispatch({ effects: display.reconfigure(raw ? [] : livePreview) });
  }, [raw, display]);

  // Le texte a changé ailleurs (autre onglet) : l'éditeur suit.
  useEffect(() => {
    const view = editor.current;
    if (!view || view.state.doc.toString() === value) return;
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } });
  }, [value]);

  return (
    <>
      <div className="md-tools" role="toolbar" aria-label={t.card.tools.title}>
        {TOOLS.map(([label, icon, run]) => (
          <button
            key={label}
            type="button"
            title={label}
            aria-label={label}
            onMouseDown={(e) => e.preventDefault()} // le texte garde sa sélection
            onClick={() => editor.current && run(editor.current)}
          >
            <Icon name={icon} size={15} />
          </button>
        ))}
      </div>
      <div ref={box} className={'md-editor' + (raw ? ' raw' : '')} />
    </>
  );
}
