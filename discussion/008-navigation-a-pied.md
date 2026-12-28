# 008 — Se déplacer à pied dans un lieu

- **Statut :** réalisé, à l'essai (28/12/2026)
- **Créé :** 2026-12-28
- **Lié à :** [005](005-cubes-de-structure.md) (les cubes font les murs, estrades et escaliers), [007](007-version-mobile.md) (le clic au sol servira au tactile)

## Idée (formulation d'Harmonichts)

> Nous allons donner la possibilité de passer à une vue à la première personne, se déplaçant dans le lieu. Le switch se fera via une option en bas à droite. Chaque mode de navigation disposera d'une position par défaut, réinitialisable. Le mode de navigation et la dernière position seront associés aux lieux.
> L'implémentation de bloc permet de créer un décor dans lequel on se déplace tel un musée ou une exposition.

## Décisions

Choisi par Harmonichts (28/12/2026) :

- **Déplacement :** clavier, glisser pour regarder, et clic au sol pour y aller. Le curseur reste libre.
- **Cubes :** ils bloquent ; une marche basse se monte, et on marche dessus. Les cubes creux se traversent.
- **Position de départ :** automatique, remplaçable par lieu et par vue (« Départ ici »).
- **Mode Modifier :** tout reste possible à pied.

Décidé par Écho, à revoir au besoin :

- **Vue et position de départ** sont dans le document : elles s'annulent (Ctrl+Z), s'exportent et suivent le lieu.
- **Dernière position** : retenue par le navigateur, hors du document. Elle ne s'annule pas et n'est pas dans les sauvegardes.
- Un nouveau lieu s'ouvre en vue d'ensemble. Revenir dans un lieu y reprend la dernière position, quelle que soit la porte.
- Marche franchie : un demi-niveau au plus. Yeux à 1,6 unité, soit un niveau et demi.
- On ne sort pas du damier. Liens, photos et portes ne bloquent pas ; une porte se franchit au clic, pas en marchant dedans.
- Touche V pour changer de vue ; flèches ← → pour tourner la tête ; Maj pour aller plus vite ; molette pour avancer.
- Lieux de tags : à pied aussi, mais sans départ choisi (ils ne sont pas enregistrés).

## Réalisation

- Règles : `src/domain/navigation.ts`, tests dans `tests/walking.test.ts`.
- Écran : `src/scene/Walk.tsx` (marche), `src/scene/Camera.tsx` (trajets, portes) ; mémoire dans `src/state/navigation.ts`.
- Limites connues : un cube arrondi (sphère, cône…) bloque comme la boîte qui l'entoure ; le clic au sol va tout droit et glisse le long des murs, sans chercher de détour.
