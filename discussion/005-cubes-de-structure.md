# 005 — Cubes de structuration de l'espace, empilables, porteurs d'objets

- **Statut :** réalisé, à l'essai (24/12/2026)
- **Créé :** 2026-10-16
- **Vue concernée :** espace
- **Écho :** proche de `Pacline/Alpha/interactive.html` (éditeur de voxels three.js : cubes posés sur la grille ou sur la face d'un autre cube). Peut servir de base de départ.
- **Lié à :** [003](003-glisser-sur-les-portes.md) (réorganisation de l'espace par glisser-déposer)

## Idée (formulation d'Harmonichts)

> Pouvoir créer des éléments de structuration d'espace : des cubes positionnables dans l'env, indépendamment du cadrialage, empilables, tant au-dessus qu'en dessous des autres cubes. Ces cubes peuvent recevoir sur leur surface des objets liés, à l'instar du quadrillage.
> Le cube n'est qu'esthétique, ils servent à mettre en scène les éléments.
> Le cube peuvent être très fin et opaque, ou volumineux et translucide. Dans un soucis de simplicité pour les utilisateurs, on ne crée pas de dépendance forte entre ces éléments et le reste. Ainsi, les cubes peuvent servir de mur, comme d'étagère, comme des cubes englobant un ensemble d'élément. 

## Ce que cela recouvre

- Un nouveau type d'élément, le **cube**, qui n'est ni un lien ni une porte : il sert à bâtir le décor (estrades, murs, étagères, tours…).
- Les cubes occupent une case du damier et se superposent.
- Le dessus d'un cube devient une surface où poser liens et portes, comme le sol.


## Questions à trancher

- **Empiler « en dessous » :** insérer un cube sous une pile fait-il monter toute la pile (cubes et objets posés dessus) ? Ou le dessous n'est accessible que s'il y a de la place (cube suspendu) ? => **Le dessous n'est accessible que s'il y a de la place.** 
- **Surfaces utilisables :** uniquement le dessus, ou aussi les faces latérales (objets accrochés comme sur un mur) ? => **Le dessus et les côtés.**
- **Lien avec les 5 niveaux actuels :** aujourd'hui un lien peut flotter en hauteur (Maj + glisser). Les cubes remplacent-ils ce système (un objet en hauteur doit reposer sur un cube), ou les deux coexistent ? => **les deux coexistent.** 
- **Hauteur maximale** d'une pile : les 5 niveaux actuels, ou plus ? => **Dépendant des limites de l'env.** 
- **Taille :** toujours une case, ou des blocs plus grands (2 × 2, dalles, murs) ? => **Les elements disposent des mêmes propriétés que les autres : apparence, forme, dimensions. Mais aussi des propriétés spécifiques tel que de l'opacité.** 
- **Apparence :** couleur au choix, teinte du lieu, matière (verre, pierre…), étiquette ? **oui sur le modèle des autres éléments. De plus, cet element dispose d'un nom optionnel.** 
- **Déplacer un cube** déplace-t-il ce qui est posé dessus ? => **non**
- Supprimer un cube : que deviennent les objets posés dessus (ils tombent au sol, ou suppression refusée) ? => **non**
- **Création :** depuis le mode Modifier uniquement, ou à la volée (voir [001](001-ajout-a-la-volee.md)) ? => **c'est une nouvelle option d'ajout**

## Points techniques connus

- **Placement :** le calcul d'occupation du damier (`src/lib/space.ts`) devient tridimensionnel : un objet peut se poser au niveau *n* seulement si la case est vide et repose sur le sol ou sur un cube au niveau *n − 1* (selon la réponse sur les objets flottants).
- **Rendu :** cubes en `InstancedMesh` (un seul appel de dessin pour des centaines de cubes),non visibles à travers les portes.

## Décisions

Choisi par Harmonichts (24/12/2026) :

- **Position :** au quart de case, en largeur, profondeur et hauteur.
- **Collisions :** les cubes se traversent librement. Glissé sur un autre, un cube se pose dessus ; Maj + glisser règle sa hauteur, y compris dessous.
- **Surfaces :** le dessus et les côtés. Les portes ne vont que sur le dessus.
- **Souris :** un cube ne réagit qu'en mode Modifier. En mode Naviguer, les clics le traversent.

Décidé par Écho, à revoir au besoin :

- **Cube creux :** translucide et d'au moins 1 × 1 × 1, il laisse entrer les objets au lieu de les porter. Tous les autres portent. Le volet (Apparence) dit dans quel cas on est.
- Seule la forme cube a des côtés où accrocher ; les huit formes portent sur leur dessus.
- Dimensions : de 0,05 case jusqu'à celles du lieu.
- Un nouveau cube se pose sur ceux qui occupent déjà l'endroit visé.
- Un objet ajouté sans place précise évite l'intérieur des cubes qui portent.
- Un cube sans nom n'apparaît ni dans la recherche ni dans les relations proposées.

## Réalisation

- Règles : `src/domain/blocks.ts`, tests dans `tests/blocks.test.ts`.
- Aucun lien enregistré entre un cube et ce qu'il porte : l'objet garde sa case et un écart (`mount`). Déplacer ou supprimer le cube ne le change pas.
- Rendu et souris : `src/scene/Blocks.tsx`. Un maillage par cube, et non un `InstancedMesh` : formes, images et opacités diffèrent. À revoir si un lieu en compte des centaines.
- Limite connue : les parties transparentes d'une image posée sur un cube s'affichent en noir.
