import { useState, type FormEvent } from 'react';
import { countFolders, countPages, type BookmarkFolder } from '../../browser/bookmarks';
import { t } from '../../messages/fr';
import { importBookmarks } from '../../state/actions';
import { flash } from '../../state/ui';
import { closeDialog, Modal } from './Modal';

export function BookmarksDialog({ folders }: { folders: BookmarkFolder[] }) {
  const [checked, setChecked] = useState<ReadonlySet<BookmarkFolder>>(new Set());

  function toggle(folder: BookmarkFolder) {
    const next = new Set(checked);
    if (!next.delete(folder)) next.add(folder);
    setChecked(next);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (importBookmarks([...checked])) closeDialog();
    else flash(t.dialogs.pickOne);
  }

  return (
    <Modal>
      <form onSubmit={submit}>
        <h2>{t.dialogs.bookmarksTitle}</h2>
        <p className="hint">{t.dialogs.bookmarksHint}</p>
        <div className="bm-list">
          {folders.map((folder, i) => (
            <label key={i}>
              <input type="checkbox" checked={checked.has(folder)} onChange={() => toggle(folder)} />
              <span>{folder.path}</span>
              <span className="count">
                {[
                  t.common.links(countPages(folder)),
                  countFolders(folder) ? t.common.places(countFolders(folder)) : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </label>
          ))}
        </div>
        <menu>
          <span className="spacer" />
          <button type="button" onClick={closeDialog}>
            {t.common.cancel}
          </button>
          <button type="submit" className="primary">
            {t.common.add}
          </button>
        </menu>
      </form>
    </Modal>
  );
}
