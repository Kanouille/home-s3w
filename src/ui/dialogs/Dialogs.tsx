import { useImageSource } from '../../browser/images';
import { useUi } from '../../state/ui';
import { AssetsDialog } from './AssetsDialog';
import { BookmarksDialog } from './BookmarksDialog';
import { CardDialog } from './CardDialog';
import { CardsDialog } from './CardsDialog';
import { HelpDialog, WelcomeDialog } from './Help';
import { HistoryDialog } from './HistoryDialog';
import { closeDialog, Modal } from './Modal';
import { Palette } from './Palette';
import { ThesaurusDialog } from './ThesaurusDialog';

/** Photo en grand ; un clic la ferme. */
function Viewer({ source, title }: { source: string; title: string }) {
  const src = useImageSource(source);
  return (
    <Modal className="viewer">
      <figure onClick={closeDialog}>
        {src && <img src={src} alt={title} />}
        <figcaption>{title}</figcaption>
      </figure>
    </Modal>
  );
}

export function Dialogs() {
  const dialog = useUi((s) => s.dialog);
  switch (dialog?.kind) {
    case 'viewer':
      return <Viewer source={dialog.source} title={dialog.title} />;
    case 'card':
      return <CardDialog key={dialog.itemId} itemId={dialog.itemId} />;
    case 'new-note':
      return <CardDialog key="new" draft={dialog} />;
    case 'assets':
      return <AssetsDialog links={dialog.links} label={dialog.label} />;
    case 'cards':
      return <CardsDialog cards={dialog.cards} name={dialog.name} />;
    case 'bookmarks':
      return <BookmarksDialog folders={dialog.folders} />;
    case 'history':
      return <HistoryDialog pages={dialog.pages} skipped={dialog.skipped} />;
    case 'palette':
      return (
        <Modal className="palette-dialog">
          <Palette />
        </Modal>
      );
    case 'thesaurus':
      return <ThesaurusDialog termId={dialog.termId} />;
    case 'help':
      return <HelpDialog />;
    case 'welcome':
      return <WelcomeDialog />;
    default:
      return null;
  }
}
