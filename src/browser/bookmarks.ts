import type { Folder } from '../commands/import-commands';
import { extension } from './platform';

/** Dossier de favoris proposé à l'import. path : son emplacement dans les favoris. */
export interface BookmarkFolder extends Folder {
  path: string;
}

type Node = chrome.bookmarks.BookmarkTreeNode;

/** Un dossier avec tout ce qu'il contient ; les sous-dossiers sans aucun lien sont écartés. */
function readFolder(node: Node): Folder {
  const children = node.children ?? [];
  return {
    name: node.title,
    pages: children
      .filter((c) => /^(https?|file):/i.test(c.url ?? ''))
      .map((c) => ({ url: c.url!, title: c.title })),
    folders: children
      .filter((c) => !c.url && c.title)
      .map(readFolder)
      .filter(hasContent),
  };
}
const hasContent = (folder: Folder) => folder.pages.length > 0 || folder.folders.length > 0;

export const countPages = (folder: Folder): number =>
  folder.folders.reduce((sum, child) => sum + countPages(child), folder.pages.length);
export const countFolders = (folder: Folder): number =>
  folder.folders.reduce((sum, child) => sum + countFolders(child), folder.folders.length);

function collect(nodes: Node[], path: string[], found: BookmarkFolder[]) {
  for (const node of nodes) {
    if (node.url) continue;
    const here = node.title ? [...path, node.title] : path;
    if (node.title) {
      const folder = readFolder(node);
      if (hasContent(folder)) found.push({ ...folder, path: here.join(' › ') });
    }
    collect(node.children ?? [], here, found);
  }
}

/** Tous les dossiers de favoris nommés. L'autorisation doit déjà être accordée. */
export async function readBookmarks(): Promise<BookmarkFolder[]> {
  const found: BookmarkFolder[] = [];
  collect(await extension!.bookmarks.getTree(), [], found);
  return found;
}
