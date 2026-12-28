// Paquets à distribuer, dans releases/ : Chrome / Edge et Firefox, manifeste à la racine du zip.
// À lancer par `npm run package`, qui vérifie et compile d'abord.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
mkdirSync('releases', { recursive: true });
for (const [folder, suffix] of [
  ['dist', ''],
  ['dist-firefox', '.firefox'],
]) {
  const file = resolve('releases', `HomeS3W.${version}${suffix}.zip`);
  rmSync(file, { force: true });
  execFileSync('zip', ['-qr', file, '.'], { cwd: folder });
  console.log(file);
}
