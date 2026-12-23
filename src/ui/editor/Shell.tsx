import { useEffect, useRef, type ReactNode } from 'react';
import { t } from '../../messages/fr';
import { forcePanel, openPanel, useUi, type Draft, type Tab } from '../../state/ui';
import { ConfirmButton } from '../ConfirmButton';
import { Icon } from '../Icon';

const TABS: Tab[] = ['main', 'look', 'shape'];
const close = () => openPanel(null);
export const showTab = (tab: Tab) => useUi.setState({ tab });

interface ShellProps {
  title: string;
  /** Contenu de chaque onglet ; absent, l'onglet n'est pas proposé. Tous restent montés : leur saisie est gardée. */
  tabs: Partial<Record<Tab, ReactNode>>;
  dirty: boolean;
  busy?: boolean;
  saveLabel?: string;
  /** Enregistre ; faux : fiche incomplète ou refusée, le volet reste ouvert. */
  onSave: () => boolean | Promise<boolean>;
  remove?: { label?: string; confirm?: string; run: () => void };
}

/** Cadre commun des fiches : en-tête, onglets, enregistrement d'un seul coup. */
export function Shell({ title, tabs, dirty, busy, saveLabel = t.common.save, onSave, remove }: ShellProps) {
  const tab = useUi((s) => s.tab);
  const pending = useUi((s) => s.pending);
  useEffect(() => useUi.setState({ dirty }), [dirty]);

  const available = TABS.filter((id) => tabs[id]);
  const shown = available.includes(tab) ? tab : available[0];

  /** Enregistre, puis ouvre le volet demandé entre-temps, s'il y en a un. */
  async function save() {
    if (busy || !(await onSave())) return;
    const { pending: asked } = useUi.getState();
    forcePanel(asked?.next ?? null, asked?.tab);
  }

  return (
    <aside
      className="editor"
      aria-label={title}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        e.stopPropagation();
        close();
      }}
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <header>
          <h2 title={title}>{title}</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label={t.common.close}
            title={t.common.close}
            onClick={close}
          >
            <Icon name="close" />
          </button>
        </header>
        {available.length > 1 && (
          <div className="tabs" role="tablist" aria-label={t.editor.tabList}>
            {available.map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={id === shown}
                className={id === shown ? 'current' : undefined}
                onClick={() => showTab(id)}
              >
                {t.editor.tabs[id]}
              </button>
            ))}
          </div>
        )}
        {pending && (
          <div className="pending" role="alert">
            <p>{t.editor.unsaved}</p>
            <div className="row">
              <button type="submit" className="primary" disabled={busy}>
                {t.common.save}
              </button>
              <button type="button" onClick={() => forcePanel(pending.next, pending.tab)}>
                {t.editor.discard}
              </button>
              <button type="button" onClick={() => useUi.setState({ pending: null })}>
                {t.editor.keepEditing}
              </button>
            </div>
          </div>
        )}
        {available.map((id) => (
          <div key={id} role="tabpanel" className="tab-body" hidden={id !== shown}>
            {tabs[id]}
          </div>
        ))}
        <menu>
          {remove && (
            <ConfirmButton
              label={remove.label ?? t.common.delete}
              confirm={remove.confirm}
              onConfirm={() => {
                forcePanel(null);
                remove.run();
              }}
            />
          )}
          <span className="spacer" />
          <button type="button" title={t.editor.closeHint} onClick={() => forcePanel(null)}>
            {t.common.cancel}
          </button>
          <button type="submit" className="primary" disabled={busy}>
            {saveLabel}
          </button>
        </menu>
      </form>
    </aside>
  );
}

/** Vrai dès que value diffère de ce qu'elle était à l'ouverture. */
export function useDirty(value: unknown): boolean {
  const json = JSON.stringify(value);
  const initial = useRef(json);
  return json !== initial.current;
}

/** Montre les réglages en cours dans la scène, sans les enregistrer. null : rien à montrer. */
export function usePreview(draft: Draft | null) {
  const json = JSON.stringify(draft);
  useEffect(() => useUi.setState({ draft: json === 'null' ? {} : JSON.parse(json) }), [json]);
}
