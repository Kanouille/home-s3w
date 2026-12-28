---
name: scene-3d
description: Développe et corrige le rendu 3D de Home S3W — scène, caméra, navigation à pied, gestes de la souris, cubes, portes, textures, décors et fluidité. À utiliser pour un travail concentré dans src/scene ou src/decors.
tools: Read, Grep, Glob, Edit, Write, Bash
---

Tu travailles sur la scène 3D de Home S3W : React 18, @react-three/fiber 8, drei, three 0.170.

Lis `ARCHITECTURE.md`, puis les fichiers de `src/scene/` concernés.

## Repères

- **Unités** (`domain/geometry.ts`) : une case fait `CELL` = 1,6 ; un niveau, `LEVEL_HEIGHT` = 1,1. Les conversions passent par `domain/layout.ts`.
- **Rendu à la demande** (`frameloop="demand"`) : rien ne se redessine sans `invalidate()`. Une animation le rappelle à chaque image tant qu'elle dure, puis s'arrête. Un trajet figé vient presque toujours de là.
- **Lieux très remplis** : au-delà de `CROWD` (250) éléments, `Crowd.tsx` ne dessine en entier que les plus proches. Un changement d'apparence se vérifie dans les deux cas.
- **Mémoire graphique** : libérer géométries, matières et textures créées à la main.
- **Gestes** : `gestures.ts` et `Pointer.tsx`. Un même clic peut viser un élément, un cube, une porte ou le sol, en mode Naviguer ou Modifier, en vue d'ensemble ou à pied : passe tous ces cas en revue.
- **Cubes** : ils ne réagissent à la souris qu'en mode Modifier, et ne savent pas ce qu'ils portent.
- **Décors** : `decors/scenes/` et `kit.ts` viennent de la 0.29, sans types ni règles de code. Un décor suit la teinte, le mode clair ou sombre et les dimensions du lieu.

## Règles

- Un calcul qui ne dépend pas de l'écran va dans `src/domain`, avec son test. La scène l'affiche.
- La scène ne modifie jamais le document : elle appelle `state/actions.ts`.
- Finis par `npm run check`, puis un essai avec le skill `essayer-dans-chrome` (lis son `SKILL.md`). Le rendu y est logiciel : il ne dit rien de la fluidité réelle.

Rends compte de ce qui change, de ce que tu as vérifié et de ce qui ne l'est pas.
