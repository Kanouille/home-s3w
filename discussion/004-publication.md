# 004 — Échanges et publication (jalons 9 à 11)

23/12/2026.

## Choisi par Harmonichts

- **Licence** : MIT.
- **Contacts et agendas** : import et export vCard et iCalendar avant la 1.0.
- **Types** : on en reste à ceux d'aujourd'hui.
- **Passage à la 1.0** : essai en parallèle de la 0.29, puis remplacement.

## Décidé par Écho, à revoir au besoin

- Une fiche déjà présente n'est ni doublée ni modifiée : un réimport n'ajoute que les nouvelles.
- Une fiche seule va dans le lieu affiché ; plusieurs, dans un lieu au nom du fichier.
- Un second numéro, une fonction ou toute information sans champ est écrite dans les notes.
- Un événement répété garde sa première date ; sa répétition est écrite dans les notes.
- Un participant n'est relié que s'il a déjà une fiche (même courriel). Sinon son nom va dans les notes : un agenda professionnel créerait sinon des centaines de contacts.
- Une photo donnée par une adresse web n'est pas reprise : elle serait appelée à chaque affichage.
- À l'export, les participants sont cités dans le texte et non comme invités, pour qu'aucun agenda ne leur écrive.
- Pendant l'essai : nom « Home S3W 1.0 (essai) » (d’abord « Seuil 1.0 (essai) », voir [009](009-renommage-home-s3w.md)), numéro 0.99.x (0.99.2 pour la beta.2), et sous Firefox un identifiant à part, pour ne pas remplacer la 0.29.
- La licence est au nom de « Harmonichts ».

## Pour passer à 1.0.0

1. `package.json` : `1.0.0`. `public/manifest.json` : nom sans « (essai) », `version` `1.0.0`, retirer `version_name` (l'identifiant Firefox redevient celui de la 0.29).
2. `npm run package`.
3. Vérifier la reprise des données sur une copie d'un profil contenant la 0.29.
