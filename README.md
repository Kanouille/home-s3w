# Home S3W v1

Page d'accueil de navigateur en 3D : des éléments rangés dans des lieux, reliés par des portes.

> **Version d'essai (1.0.0-beta.2).**
> La version de tous les jours reste la 0.29.

## Développer

Node.js 22. `npm ci`, puis :

- `npm run check` : types, règles de code, tests ;
- `npm run build` : extension Chrome / Edge dans `dist/` ;
- `npm run build:firefox` : les deux variantes, Firefox dans `dist-firefox/` ;
- `npm run package` : vérifie, compile et range les deux zips dans `releases/`.

Essayer : `chrome://extensions` › mode développeur › « Charger l'extension non empaquetée » › `dist/`. Ses données sont séparées de celles de la 0.29 ; pour les reprendre, exporter depuis la 0.29 puis, dans le menu …, « Restaurer une sauvegarde » (remplace tout, annulable).

Par où commencer : [ARCHITECTURE.md](ARCHITECTURE.md), puis `src/domain/document.ts`. Les choix et leurs raisons sont dans [discussion/](discussion/).

## Jalons

| # | Jalon | État |
|---|---|---|
| 1 | Tests et modèle : identifiants, objets et présences, types, tags | fait |
| 2 | Commandes, transactions, annulation signée | fait |
| 3 | Stockage, images hors du document, conversion des données 0.x | fait |
| 4 | Scène 3D et interface | fait |
| 5 | Sélection multiple, alias et raccourcis à l'écran | fait |
| 6 | Thésaurus et lieux de tags | fait |
| 7 | Notes markdown | fait |
| 8 | Fiches typées et relations | fait |
| 9 | Contacts et agendas : import et export vCard et iCalendar | fait |
| 10 | Publication open source : licence, contribution, paquets | prête, dépôt public à ouvrir |
| – | Cubes de décor, navigation à pied ([005](discussion/005-cubes-de-structure.md), [008](discussion/008-navigation-a-pied.md)) | à l'essai |
| 11 | Essai en parallèle de la 0.29, puis version 1.0.0 | en cours |

Évolutions : [RELEASE.md](RELEASE.md). Contribuer : [CONTRIBUTING.md](CONTRIBUTING.md). Licence : [MIT](LICENSE).
