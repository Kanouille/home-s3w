import { useMemo } from 'react';
import { t } from '../messages/fr';
import { useNavigation } from '../state/navigation';
import { activeTool, placeOf, useHover, useUi } from '../state/ui';
import { showHelp } from './menu-items';

/** Bas gauche : l'élément survolé, la date du jour, et l'aide courte du mode en cours. */
export function StatusBar() {
  const tool = useUi(activeTool);
  const isWalking = useNavigation(useUi((s) => placeOf(s.trail))) === 'walk';
  const hover = useHover((s) => s.hover);
  const today = useMemo(() => t.common.today(), []);
  return (
    <footer className="space-ui">
      <p className="space-status" role="status" title={hover ? `${hover.title} ${hover.detail}` : undefined}>
        {hover && (
          <>
            <strong>{hover.title}</strong> {hover.detail}
          </>
        )}
      </p>
      <p className="today">{today}</p>
      {tool ? (
        <p className="hint">
          {t.tools[tool].hint} · <kbd>{t.status.escape}</kbd> {t.status.escapeDoes}
        </p>
      ) : (
        <p className="hint">
          {isWalking ? t.status.walk : t.status.browse} <kbd>{t.status.context}</kbd> {t.status.contextDoes}{' '}
          <kbd>Ctrl K</kbd> {t.status.searchDoes}{' '}
          <button type="button" className="link-btn" onClick={showHelp}>
            <kbd>?</kbd> {t.status.helpDoes}
          </button>
        </p>
      )}
    </footer>
  );
}
