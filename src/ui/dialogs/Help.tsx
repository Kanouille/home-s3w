import { useEffect } from 'react';
import { t } from '../../messages/fr';
import { openDialog } from '../../state/ui';
import { Icon } from '../Icon';
import { showHelp } from '../menu-items';
import { closeDialog, Modal } from './Modal';

const GUIDE_KEY = 'seuil-guide';

/** Le guide n'a encore jamais été montré sur ce navigateur. */
export function isGuidePending(): boolean {
  try {
    return !localStorage.getItem(GUIDE_KEY);
  } catch {
    return false;
  }
}

export function HelpDialog() {
  return (
    <Modal className="wide">
      <div className="help">
        <h2>
          <Icon name="keyboard" size={18} /> {t.help.title}
        </h2>
        <div className="help-grid">
          {t.help.sections.map(({ title, rows }) => (
            <section key={title}>
              <h3>{title}</h3>
              <dl>
                {rows.map(([keys, action]) => (
                  <div key={action}>
                    <dt>
                      <span className="keys">
                        {keys.map((key) => (
                          <kbd key={key}>{key}</kbd>
                        ))}
                      </span>
                    </dt>
                    <dd>{action}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        <menu>
          <button type="button" onClick={() => openDialog({ kind: 'welcome' })}>
            {t.help.guide}
          </button>
          <span className="spacer" />
          <button type="button" className="primary" onClick={closeDialog} data-autofocus>
            {t.common.close}
          </button>
        </menu>
      </div>
    </Modal>
  );
}

export function WelcomeDialog() {
  useEffect(() => {
    try {
      localStorage.setItem(GUIDE_KEY, '1');
    } catch {
      // Sans stockage local, le guide se remontrera : sans conséquence.
    }
  }, []);
  return (
    <Modal className="wide">
      <div className="welcome">
        <h2>{t.help.welcome}</h2>
        <p className="muted">{t.help.intro}</p>
        <ol className="steps">
          {t.help.steps.map(({ icon, title, text }) => (
            <li key={title}>
              <span className="step-icon">
                <Icon name={icon} size={20} />
              </span>
              <div>
                <strong>{title}</strong>
                <p>{text}</p>
              </div>
            </li>
          ))}
        </ol>
        <menu>
          <button type="button" onClick={showHelp}>
            {t.help.all}
          </button>
          <span className="spacer" />
          <button type="button" className="primary" onClick={closeDialog} data-autofocus>
            {t.help.start}
          </button>
        </menu>
      </div>
    </Modal>
  );
}
