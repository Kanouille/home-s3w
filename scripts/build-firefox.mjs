// Variante Firefox : copie dist/ dans dist-firefox/ et adapte le manifeste.
// À lancer après `vite build` (voir `npm run build:firefox`).
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const OUT = 'dist-firefox';
rmSync(OUT, { recursive: true, force: true });
cpSync('dist', OUT, { recursive: true });

const path = `${OUT}/manifest.json`;
const m = JSON.parse(readFileSync(path, 'utf8'));
// « favicon » n'existe que sous Chrome / Edge : Firefox refuse le paquet s'il la voit.
m.permissions = m.permissions.filter((p) => p !== 'favicon');
// Pages isolées (intégrations web) : inconnues de Firefox, qui n'affiche que les cadres <iframe>.
delete m.sandbox;
delete m.content_security_policy;
m.browser_specific_settings = {
  gecko: {
    // Une version d'essai s'installe à côté de la version publiée, sans la remplacer.
    id: m.version_name ? 'homepage-essai@kanouille' : 'homepage@kanouille',
    strict_min_version: '142.0',
    // Aucune donnée ne quitte le navigateur.
    data_collection_permissions: { required: ['none'] },
  },
};
delete m.version_name; // propre à Chrome
writeFileSync(path, JSON.stringify(m, null, 2) + '\n');
console.log(`${OUT}/ prêt (manifeste Firefox).`);
