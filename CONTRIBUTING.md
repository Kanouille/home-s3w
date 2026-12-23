# Contribuer

1. Lire [ARCHITECTURE.md](ARCHITECTURE.md) : le vocabulaire et les règles tiennent en une page.
2. Pour une nouvelle fonction, ouvrir d'abord une discussion : on choisit l'approche avant d'écrire.
3. `npm ci`, puis `npm run dev` ou `npm run build`.
4. Avant de proposer : `npm run format` et `npm run check`.

## Conventions

- Noms en anglais dans le code, commentaires et interface en français.
- Un commentaire dit pourquoi, pas quoi.
- Une règle du domaine (`src/domain`, `src/commands`) vient avec son test.
- Aucune donnée personnelle dans le dépôt : ni favoris, ni sauvegarde, même pour un essai.
- Une bibliothèque de plus se justifie, et sa licence doit être compatible avec la licence MIT.

## Traduire

Tous les textes sont dans `src/messages/fr.ts`.
