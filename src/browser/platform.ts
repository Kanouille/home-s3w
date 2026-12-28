// Ce que le navigateur offre à l'extension. Hors extension (npm run dev), chaque fonction a un repli.

export const extension: typeof chrome | null =
  typeof chrome !== 'undefined' && chrome.storage?.local ? chrome : null;

const isFirefox = !!extension?.runtime?.getURL?.('').startsWith('moz-extension:');

/** Icône d'un site, lue par le navigateur (Chrome et Edge) ; null ailleurs. */
export function faviconUrl(url: string): string | null {
  if (!extension?.runtime?.getURL || isFirefox) return null;
  const address = new URL(extension.runtime.getURL('/_favicon/'));
  address.searchParams.set('pageUrl', url);
  address.searchParams.set('size', '64');
  return address.toString();
}

/** Recherche avec le moteur par défaut du navigateur. */
export function webSearch(text: string): void {
  if (extension?.search?.query) void extension.search.query({ text, disposition: 'CURRENT_TAB' });
  else location.href = 'https://www.google.com/search?q=' + encodeURIComponent(text);
}

export function openUrl(url: string, newTab = false): void {
  if (newTab) window.open(url, '_blank', 'noopener');
  else location.href = url;
}

export type PermissionResult = 'granted' | 'refused' | 'unavailable' | 'outdated' | 'reload';

/** À appeler directement depuis un clic : le navigateur l'exige. */
export async function askPermission(name: 'bookmarks' | 'history'): Promise<PermissionResult> {
  if (!extension?.permissions) return 'unavailable';
  try {
    if (!(await extension.permissions.request({ permissions: [name] }))) return 'refused';
  } catch (error) {
    console.error('[Home S3W] permissions.request', error);
    return 'outdated';
  }
  return extension[name] ? 'granted' : 'reload';
}

export const downloadJson = (data: unknown, name: string) =>
  download(JSON.stringify(data), `${name}-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');

export function download(content: string, name: string, type: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** Demande un fichier à l'utilisateur. Sans choix, la promesse ne se termine pas. */
export const pickFile = (accept: string) =>
  new Promise<File>((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => input.files?.[0] && resolve(input.files[0]);
    input.click();
  });
