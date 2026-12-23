import { useEffect, useRef, useState } from 'react';
import { runBatch, type BatchItem, type BatchResult } from '../../browser/page-assets';
import { t } from '../../messages/fr';
import { call, runAll } from '../../state/actions';
import { getDoc } from '../../state/document';
import { saveAsset } from '../../storage/asset-storage';
import { closeDialog, Modal } from './Modal';

/** Enregistre tout ce qui a été trouvé, en un seul pas d'annulation. */
async function keepResults(results: BatchResult[]) {
  const items = [];
  for (const { id, icon, preview } of results) {
    if (!icon && !preview) continue;
    items.push({
      id,
      fields: {
        ...(icon && { icon: await saveAsset(icon) }),
        ...(preview && { preview: await saveAsset(preview) }),
        fetchedAt: Date.now(),
      },
    });
  }
  // Un lien a pu être supprimé pendant la lecture.
  const alive = items.filter(({ id }) => getDoc().items[id]);
  runAll(alive.length ? [call('item.update', { items: alive })] : []);
}

/** Récupération des icônes et aperçus : progression, interruption, bilan. */
export function AssetsDialog({ links, label }: { links: BatchItem[]; label: string }) {
  const [results, setResults] = useState<BatchResult[]>([]);
  const [state, setState] = useState<'run' | 'done' | 'stopped'>('run');
  const controller = useRef<AbortController>();

  useEffect(() => {
    const current = new AbortController();
    controller.current = current;
    let shown = true;
    const got: BatchResult[] = [];
    const onDone = (result: BatchResult) => {
      got.push(result);
      if (shown) setResults([...got]);
    };
    void runBatch(links, onDone, current.signal).then(async () => {
      if (!shown) return;
      await keepResults(got);
      setState(current.signal.aborted ? 'stopped' : 'done');
    });
    return () => {
      shown = false;
      current.abort();
    };
  }, [links]);

  const stop = () => controller.current?.abort();
  const running = state === 'run';
  const failed = results.filter(({ error }) => error);
  const count = (key: 'icon' | 'preview') => results.filter((result) => result[key]).length;
  return (
    <Modal className="assets-dialog" onCancel={running ? stop : closeDialog}>
      <h2>{t.dialogs.assetsTitle}</h2>
      <p className="muted">
        {label} — {t.common.links(links.length)}
      </p>
      <progress max={links.length} value={results.length} aria-label={t.dialogs.progress} />
      <p role="status">
        {running ? `${results.length} / ${links.length} · ` : t.dialogs.assetsState[state]}
        {t.dialogs.assetsCount(count('preview'), count('icon'), failed.length)}
      </p>
      {!running && failed.length > 0 && (
        <details>
          <summary>{t.dialogs.failures(failed.length)}</summary>
          <ul className="assets-failed">
            {failed.map(({ id, title, error }) => (
              <li key={id}>
                <b>{title}</b> <span className="muted">— {error}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="hint">{t.dialogs.assetsHint}</p>
      <menu>
        <span className="spacer" />
        <button
          type="button"
          className={running ? undefined : 'primary'}
          onClick={running ? stop : closeDialog}
        >
          {running ? t.common.cancel : t.common.close}
        </button>
      </menu>
    </Modal>
  );
}
