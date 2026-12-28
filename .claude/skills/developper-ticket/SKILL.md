---
name: developper-ticket
description: Mène une évolution de Home S3W de bout en bout — options, choix, code, tests, essai, documentation. À utiliser quand Harmonichts demande de réaliser un ticket ou une évolution (« on attaque le ticket 6 », « propose des options et on développe »).
---

# Développer un ticket

## 1. Cadrer

- Lire le ticket (le créer avec `nouveau-ticket` s'il n'existe pas), `ARCHITECTURE.md` et le code concerné.
- Vérifier l'état de départ : `git status`, `npm run check`.
- Proposer les options restantes, 2 à 4 par question, la recommandée en premier. **Attendre le choix** avant de coder. Ce que le ticket tranche déjà ne se redemande pas.

## 2. Coder, du centre vers l'écran

1. `src/domain` : la règle, sans écran, avec son test.
2. `src/commands` : l'action, annulable, qui réussit ou refuse avec un motif.
3. `domain/sanitize.ts`, si un champ s'ajoute au document : facultatif et nettoyé.
4. `src/state`, puis `src/scene` et `src/ui`.
5. `src/messages/fr.ts` : tous les textes.

Penser aux autres accès à la même action : bouton, clic droit, palette Ctrl+K, clavier, aide.

## 3. Vérifier

- `npm run format`, `npm run check`, `npm run build:firefox`.
- Essai à l'écran avec `essayer-dans-chrome`.
- Si le format des données ou `src/domain` change : relecture par l'agent `relecteur`.

## 4. Documenter

- Ticket : statut, date, « Choisi par Harmonichts », « Décidé par Écho, à revoir au besoin », réalisation, limites connues.
- `discussion/README.md` : statut dans l'index.
- `RELEASE.md` : section « À venir ».
- `ARCHITECTURE.md` : seulement pour un mot, une règle ou une recette de plus.
- `README.md` : tableau des jalons, si besoin.

## 5. Rendre compte

Comment s'en servir, les décisions prises seul, les limites, ce qui n'a pas été testé. Pas de commit sans demande. Proposer `livrer-version` si l'évolution est complète.
