import { useEffect } from 'react';
import { t } from '../messages/fr';
import { useDoc } from '../state/document';
import { useUi } from '../state/ui';

/** Message au centre tant que l'Accueil est vide. */
export function EmptyState() {
  const doc = useDoc();
  const atHome = useUi((s) => s.trail.length === 1);
  return atHome && !doc.places[doc.homeId].placementIds.length ? (
    <p className="empty">{t.start.empty}</p>
  ) : null;
}

const hide = () => useUi.setState({ toast: null });

export function Toast() {
  const toast = useUi((s) => s.toast);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(hide, toast.duration);
    return () => clearTimeout(timer);
  }, [toast]);
  const { message, action } = toast ?? {};
  return (
    <div className={'toast' + (toast ? ' show' : '')} role="status" aria-live="polite">
      {message}
      {action && (
        <button
          type="button"
          className="toast-action"
          onClick={() => {
            hide();
            action.run();
          }}
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
