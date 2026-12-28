// Ce que la fenêtre d'une fiche montre en propre pour un flux et une intégration.

import { useEffect, useReducer, useRef, useState } from 'react';
import { canRunScripts, embedSource, iframesOf } from '../../browser/embeds';
import { feedOf, onFeedChange, refreshFeed } from '../../browser/feeds';
import type { Item } from '../../domain/document';
import { hostOf } from '../../domain/urls';
import { t } from '../../messages/fr';

export function FeedView({ url }: { url: string }) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [reading, setReading] = useState(false);
  useEffect(() => onFeedChange(redraw), []);
  useEffect(() => void refreshFeed(url), [url]);
  const feed = feedOf(url);
  async function reload() {
    setReading(true);
    await refreshFeed(url, true);
    setReading(false);
  }
  return (
    <>
      <ul className="feed">
        {feed?.items.map(({ title, link, date }, i) => (
          <li key={i}>
            {link ? <a href={link}>{title}</a> : <span>{title}</span>}
            {date && <time dateTime={new Date(date).toISOString()}>{t.common.dateTime(date)}</time>}
          </li>
        ))}
        {!feed?.items.length && (
          <li className="muted">{feed?.error ? t.dialogs.feedEmpty : t.editor.feedReading}</li>
        )}
      </ul>
      <p className="hint">
        {reading ? t.editor.feedReading : feed?.error ? `⚠ ${feed.error}` : feed && t.dialogs.feedAt(feed.at)}
      </p>
      <menu>
        <button type="button" onClick={reload} disabled={reading}>
          {t.dialogs.refresh}
        </button>
        {feed?.site && (
          <a className="button" href={feed.site}>
            {t.dialogs.openSite}
          </a>
        )}
      </menu>
    </>
  );
}

const SANDBOX =
  'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation allow-modals';
const ALLOW = 'autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write';

/** Un code avec scripts tourne dans embed.html, page isolée qui le reçoit par message une fois prête. */
function IsolatedCode({ code, title }: { code: string; title: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const page = frame.current?.contentWindow;
      if (page && e.source === page && e.data?.type === 'home-s3w-embed-ready')
        page.postMessage({ type: 'home-s3w-embed', code }, '*');
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [code]);
  return (
    <iframe ref={frame} src="embed.html" sandbox={SANDBOX} allow={ALLOW} allowFullScreen title={title} />
  );
}

/**
 * Un code sans script n'a que des cadres : ils s'affichent directement, chacun avec son site pour
 * origine. Dans la page isolée, ils hériteraient d'une origine opaque que beaucoup de lecteurs refusent.
 */
export function EmbedView({ item: { title, fields } }: { item: Item }) {
  const code = String(fields.code ?? '');
  const isolated = /<script\b/i.test(code) && canRunScripts();
  const frames = isolated ? [] : iframesOf(code);
  const address = String(fields.url ?? '') || embedSource(code);
  return (
    <>
      <div className="embed-box">
        {isolated && <IsolatedCode code={code} title={title} />}
        {frames.map((frame, i) => (
          <iframe
            key={i}
            src={frame.src}
            sandbox={SANDBOX + ' allow-same-origin'}
            allow={ALLOW}
            allowFullScreen
            title={frame.title || title}
          />
        ))}
        {!isolated && !frames.length && (
          <p className="muted">{canRunScripts() ? t.dialogs.embedNothing : t.dialogs.embedScripts}</p>
        )}
      </div>
      <p className="hint">
        {t.dialogs.embedBlocked}{' '}
        {address && (
          <a href={address} target="_blank" rel="noopener">
            {t.dialogs.openHost(hostOf(address))}
          </a>
        )}
      </p>
    </>
  );
}
