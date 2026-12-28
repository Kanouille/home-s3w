# 001 — Choix de départ de la v1

23/12/2026. Source : une revue du code de la 0.29 et une recherche préparatoire, restées dans le dépôt d'origine.

## Choisi par Harmonichts

- **Base** : cœur neuf ; rendu 3D repris de la 0.29, puis découpé.
- **Présences multiples** : alias (même objet ; case, taille et forme propres à chaque endroit) et raccourci (simple renvoi, signalé comme rompu si l'objet disparaît).
- **Tags** : thésaurus complet (synonymes, termes plus larges et plus précis, termes associés, note), et chaque terme s'ouvre comme un lieu généré.
- **Langue** : noms et valeurs enregistrées en anglais, commentaires en français, textes d'interface à part.
- **Accueil** : accepte aussi des éléments, plus seulement des portes.
- **Clic sur un raccourci** : ouvre directement l'objet ; « Aller à l'original » est au clic droit.
- **Interface** : menus et volet de la 0.29 repris pour atteindre la v1.
- **Éléments** : un type et une série de champs ; actions de manipulation communes à tous.

## Décidé par Écho, à revoir au besoin

- Couleur et image sont partagées par toutes les présences d'un objet.
- Un lieu ne peut pas avoir d'alias à l'intérieur de lui-même ; un raccourci, oui.
- La couleur calculée d'un lieu qui n'en a pas choisi vient de son identifiant et non plus de son rang : elle change donc à la conversion, puis reste stable.
- Une modification venue d'un autre onglet est un pas d'annulation comme un autre.
- Une image inutilisée est gardée un jour avant d'être effacée.
- Les données 0.x converties ne sont jamais effacées.

## Ouvert

aperçu markdown · relations visibles ou non · premiers types de fiches · imports vCard et iCalendar · types créés par l'utilisateur · licence.
