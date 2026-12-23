// La page de l'onglet en cours, et la fiche à en tirer. L'ouverture du bouton donne accès à cet onglet.

import { blobToWebp, ICON_SIDE, PREVIEW_SIDE, urlToWebp } from '../browser/page-assets';
import { extension, faviconUrl } from '../browser/platform';
import { normalizeUrl } from '../domain/urls';
import { saveAsset } from '../storage/asset-storage';

export interface CurrentPage {
  url: string;
  title: string;
  icon?: string;
  windowId: number;
}

/** null : page interne du navigateur, qui ne peut pas être ajoutée. */
export async function currentPage(): Promise<CurrentPage | null> {
  if (!extension?.tabs) return null;
  const [tab] = await extension.tabs.query({ active: true, currentWindow: true });
  const url = tab?.url && /^(https?|file):/i.test(tab.url) ? normalizeUrl(tab.url) : null;
  return url ? { url, title: (tab.title ?? '').trim(), icon: tab.favIconUrl, windowId: tab.windowId } : null;
}

async function captureOf({ windowId }: CurrentPage): Promise<string | undefined> {
  try {
    const shot = await extension!.tabs.captureVisibleTab(windowId, { format: 'jpeg', quality: 85 });
    return await saveAsset(await blobToWebp(await (await fetch(shot)).blob(), PREVIEW_SIDE));
  } catch {
    return undefined; // boutique d'extensions, PDF… : la page est rangée sans capture
  }
}

/** Icône de l'onglet, sinon celle que garde le navigateur (certains sites refusent la leur hors de leur page). */
async function iconOf({ url, icon }: CurrentPage): Promise<string | undefined> {
  for (const source of [icon, faviconUrl(url)]) {
    if (!source || !/^(https?:|data:image\/|chrome-extension:)/.test(source)) continue;
    try {
      return await saveAsset(await urlToWebp(source, ICON_SIDE));
    } catch {
      // On essaie la suivante.
    }
  }
  return undefined;
}

/** Champs du lien à créer pour cette page. */
export async function linkFields(
  page: CurrentPage,
  withCapture: boolean,
): Promise<Record<string, string | number>> {
  const preview = withCapture ? await captureOf(page) : undefined;
  const icon = await iconOf(page);
  return {
    url: page.url,
    ...(icon && { icon }),
    ...(preview && { preview }),
    ...((icon || preview) && { fetchedAt: Date.now() }),
  };
}
