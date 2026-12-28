import { useEffect, useState } from 'react';
import { t } from './messages/fr';
import { Scene } from './scene/Scene';
import { usePlaceLook } from './scene/Setting';
import { followDocument, redo, undo } from './state/actions';
import { openSession } from './state/document';
import { flash, useUi } from './state/ui';
import { loadDocument, onDocumentSaved, saveDocument } from './storage/document-storage';
import { ActionButton } from './ui/ActionButton';
import { BasketTray } from './ui/BasketTray';
import { Dialogs } from './ui/dialogs/Dialogs';
import { isGuidePending } from './ui/dialogs/Help';
import { Editor } from './ui/editor/Editor';
import { ContextMenu } from './ui/Menu';
import { showHelp, showPalette } from './ui/menu-items';
import { EmptyState, Toast } from './ui/Overlays';
import { SelectionBar } from './ui/SelectionBar';
import { StatusBar } from './ui/StatusBar';
import { SEARCH_ID, TopBar } from './ui/TopBar';

/** Ouvre le document enregistré et relie la session à l'interface et au stockage. */
async function start() {
  const doc = await loadDocument();
  const session = openSession(doc);
  session.subscribe((next, origin) => {
    followDocument();
    // Un changement venu du stockage y est déjà.
    if (origin === 'external') return;
    saveDocument(next).catch((error) => {
      console.error('[Home S3W] enregistrement', error);
      flash(t.start.saveFailed, 8000);
    });
  });
  onDocumentSaved((saved) => session.replace(saved, 'external', 'external'));
  useUi.setState({
    loaded: true,
    trail: [doc.homeId],
    dialog: isGuidePending() ? { kind: 'welcome' } : null,
  });
}
let started: Promise<void> | undefined;

/** Raccourcis valables partout. Ceux de la scène sont dans scene/Camera.tsx. */
function onKeyDown(e: KeyboardEvent) {
  if (!useUi.getState().loaded || e.altKey || document.querySelector('dialog[open]')) return;
  const key = e.key.toLowerCase();
  const modified = e.ctrlKey || e.metaKey;
  const inField = e.target instanceof Element && !!e.target.closest('input, textarea, select');
  const action =
    modified && key === 'k' && !e.shiftKey
      ? showPalette
      : inField // un champ garde ses caractères et son propre Ctrl+Z
        ? undefined
        : modified
          ? key === 'y' || (key === 'z' && e.shiftKey)
            ? redo
            : key === 'z'
              ? undo
              : undefined
          : { '?': showHelp, '/': () => document.getElementById(SEARCH_ID)?.focus() }[key];
  if (!action) return;
  e.preventDefault();
  action();
}

/** L'interface suit le mode clair ou sombre du lieu ; à défaut, celui du système. */
function useTheme() {
  const { mode } = usePlaceLook(useUi((s) => s.trail)).look;
  useEffect(() => {
    const { dataset } = document.documentElement;
    if (mode) dataset.theme = mode;
    else delete dataset.theme;
  }, [mode]);
}

function Space() {
  useTheme();
  return (
    <>
      <Scene />
      <TopBar />
      <StatusBar />
      <ActionButton />
      <Editor />
      <SelectionBar />
      <BasketTray />
      <EmptyState />
      <ContextMenu label={t.dial.actions} />
      <Dialogs />
      <Toast />
    </>
  );
}

export function App() {
  const loaded = useUi((s) => s.loaded);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    started ??= start();
    started.catch((error) => {
      console.error('[Home S3W] ouverture', error);
      setFailed(true);
    });
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  // Données illisibles : ouvrir un espace vide les ferait écraser au premier changement.
  if (failed) return <p className="empty">{t.start.failed}</p>;
  return loaded ? <Space /> : null;
}
