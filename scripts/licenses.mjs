// Greffon Vite : joint au paquet la licence de Home S3W et celles des bibliothèques qu'il contient
// vraiment, comme elles le demandent.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const LICENSE_FILE = /^licen[cs]e/i;
/** Du code ou un texte repris par ces licences : sans leur fichier, le nom et l'auteur suffisent à les citer. */
const authorOf = ({ author }) => (typeof author === 'string' ? author : (author?.name ?? 'ses auteurs'));

export function licenses() {
  return {
    name: 'home-s3w-licenses',
    apply: 'build',
    generateBundle(_, bundle) {
      const roots = new Set();
      for (const chunk of Object.values(bundle)) {
        for (const [id, { renderedLength }] of Object.entries(chunk.modules ?? {})) {
          const root = /^.*\/node_modules\/(?:@[^/]+\/)?[^/]+/.exec(id.replace(/^\0/, ''))?.[0];
          if (root && renderedLength && existsSync(join(root, 'package.json'))) roots.add(root);
        }
      }
      const notices = [...roots].map((root) => {
        const about = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
        const file = readdirSync(root).find((name) => LICENSE_FILE.test(name));
        const text = file
          ? readFileSync(join(root, file), 'utf8').trim()
          : `${about.license} — © ${authorOf(about)}. ${about.homepage ?? ''}`.trim();
        return { title: `${about.name} ${about.version} (${about.license})`, text };
      });
      notices.sort((a, b) => a.title.localeCompare(b.title));
      const rule = '\n\n' + '-'.repeat(72) + '\n\n';
      const source = [
        `Home S3W\n\n${readFileSync('LICENSE', 'utf8').trim()}`,
        'Bibliothèques incluses',
        ...notices.map(({ title, text }) => `${title}\n\n${text}`),
      ].join(rule);
      this.emitFile({ type: 'asset', fileName: 'LICENSES.txt', source: source + '\n' });
    },
  };
}
