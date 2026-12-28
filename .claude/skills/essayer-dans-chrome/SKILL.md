---
name: essayer-dans-chrome
description: Lance Home S3W dans un Chrome sans affichage, sur un lieu fabriqué, pour cliquer, glisser, taper, capturer l'écran et lire ce qui est enregistré. À utiliser pour vérifier un changement à l'écran ou reproduire un défaut, au-delà des tests.
---

# Essayer dans Chrome

`scripts/essai.mjs` démarre Vite et Chrome avec un profil jetable, joue un scénario, puis arrête ce qu'il a lancé, même en cas d'erreur. Le profil habituel de l'utilisateur n'est jamais touché.

```sh
export PATH=$HOME/.local/opt/node/bin:$PATH
node .claude/skills/essayer-dans-chrome/scripts/essai.mjs <scenario.mjs> [dossier des captures]
```

Écrire le scénario dans un dossier temporaire. `scripts/exemple.mjs` montre la forme : un `document` facultatif et une fonction par défaut qui reçoit la page.

| Outil | Effet |
|---|---|
| `p.button('À pied')` | clique le bouton qui porte ce texte ; erreur s'il est absent |
| `p.menu()` | ouvre le menu rond, en bas à droite |
| `p.click(x, y)`, `p.drag(x, y, x2, y2)` | souris, fenêtre de 1280 × 800 |
| `p.tap('v')`, `p.hold('z', 500)` | clavier |
| `p.shot('nom')` | capture ; la regarder avec Read |
| `p.doc()` | document enregistré |
| `p.pose('home')` | dernière position dans ce lieu |
| `p.evaluate('…')`, `p.reload()`, `p.sleep(ms)` | le reste |

## Pièges

- Attendre la fin des trajets (1 à 2 s) avant une capture ou un clic. La dernière position s'enregistre avec un délai ; `p.pose` l'attend.
- À l'ouverture, la recherche a le focus : une touche tapée trop tôt y va.
- Un menu resté ouvert change l'effet du clic suivant.
- Le rendu est logiciel : il ne dit rien de la fluidité.
- C'est la page de développement, pas l'extension : favoris, historique, icônes, bouton du navigateur et permissions n'y sont pas. Le dire dans le compte rendu.

N'utiliser que des données fabriquées, jamais `tests/data/` ni une vraie sauvegarde, sauf demande explicite.
