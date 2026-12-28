# 009 — Renommer le projet « Home S3W »

- **Statut :** réalisé (28/12/2026)
- **Créé :** 28/12/2026
- **Lié à :** [004](004-publication.md)

## Idée (formulation d'Harmonichts)

> Nous allons renommer le projet « Home S3W » au lieu de Seuil.

## Décisions

Choisi par Harmonichts (28/12/2026) : le nom « Home S3W ».

Décidé par Écho, à revoir au besoin :

- **Gardent l'ancien nom**, pour ne couper personne de ses données : clés de stockage `seuil-*`, base IndexedDB `seuil`, formats `seuil` et `seuil-backup`, UID `@seuil` des fiches exportées. Les identifiants Firefox ne changent pas non plus.
- **« Seuil 0.x »** reste le nom de l'ancienne version.
- Formes techniques : `home-s3w` (paquet npm, noms des sauvegardes), `HomeS3W.<version>.zip` (paquets), `HomeDocument` (type du document, ex-`SeuilDocument`).
- Numéro de version inchangé ; les zips déjà livrés gardent leur nom.
