# Architecture

```
src/domain/     Les règles, sans écran ni navigateur. Données simples et fonctions.
                exchange/ lit et écrit les fichiers vCard et iCalendar.
src/commands/   Les actions. Seule façon de modifier le document.
src/storage/    Document, images, fichiers de sauvegarde.
src/browser/    Accès au navigateur : favoris, historique, images, flux, pages web.
src/state/      Session ouverte, état de l'interface, actions qui lancent les commandes et affichent le résultat.
src/scene/      Rendu 3D d'un lieu, déplacements, gestes.
src/decors/     Les décors. scenes/ et kit.ts viennent de la 0.29, sans typage ni règles de code.
src/ui/         Barres, menus, panier, palette, fenêtres (dialogs/), volet (editor/).
src/popup/      Fenêtre du bouton du navigateur. Écrit directement dans le stockage.
src/messages/   Textes de l'interface.
```

Les dépendances vont vers `domain`, qui n'importe rien des autres dossiers. ESLint le vérifie.

## Vocabulaire

Un mot par notion, le même dans le code et dans les échanges.

| Français | Code | Sens |
|---|---|---|
| Élément | `Item` | Un lien, une photo, une note… : un type et des champs, dont ses notes en markdown (`body`) |
| Lieu | `Place` | Un sol, une apparence, un contenu |
| Objet | `Taggable` | Élément ou lieu : ce qui porte couleur, image et tags |
| Présence | `Placement` | Un objet posé dans un lieu : case, taille, forme, orientation |
| Porte | `gate` | La présence d'un lieu dans un autre |
| Cube | `block` | Élément de décor, placé au quart de case, qui peut porter des objets |
| Appui | `mount` | Écart entre une présence et sa case, sur un cube ou contre un de ses côtés |
| Alias | `instance` | Présence supplémentaire d'un même objet ; toutes se valent |
| Raccourci | `shortcut` | Renvoi vers un objet, qui ne le garde pas en vie |
| Terme | `Term` | Entrée du thésaurus, utilisée comme tag |
| Lieu de tag | `tag-places.ts` | Lieu déduit d'un terme, jamais enregistré |
| Relation | `relation` (genre de champ) | Lien d'un élément vers d'autres, lisible des deux côtés |
| Fiche | `CardDialog` | Fenêtre d'un élément : informations, relations, notes |
| Navigation | `navigation` | Vue d'ensemble (`overview`) ou à pied (`walk`), propre à chaque lieu |
| Position | `Pose` | Où est l'œil, et le point qu'il regarde |
| Accueil | `home` | Lieu de départ |

## Règles à connaître

- **Tout se désigne par identifiant**, jamais par position.
- **Un objet vit tant qu'il lui reste une instance.** Un lieu supprimé emporte son contenu, sauf ce qui est aussi ailleurs.
- **Les instances de lieux ne bouclent jamais.** Les raccourcis le peuvent.
- `findProblems` (`domain/integrity.ts`) énonce ces invariants ; les tests l'appliquent après chaque commande.
- **Le document, ou la vue.** `useDoc` donne ce qui est enregistré ; `useView` y ajoute les lieux de tags. Un identifiant venu de l'écran (chemin, survol, sélection) se lit dans la vue ; `storedPlacement` rend la présence enregistrée correspondante.
- **Un cube ne sait pas ce qu'il porte.** Rien n'est enregistré entre eux : le déplacer ou le supprimer laisse les objets où ils sont (`domain/blocks.ts`).
- **La position de départ est dans le document, la dernière position non** : elle reste dans le navigateur (`storage/position-storage.ts`).
- **L'interface ne modifie jamais le document** : elle passe par `state/actions.ts`. Plusieurs commandes liées passent par `transact` et ne font qu'un pas d'annulation.
- **Le markdown est enregistré tel quel.** Un seul analyseur (Lezer) sert à l'éditeur, aux titres et aux écrans 3D ; l'éditeur ne se charge qu'à l'ouverture d'une fiche.
- **Rien n'est perdu en silence à l'import** : une information sans champ rejoint les notes de la fiche (`exchange/card.ts`).
- **Une commande réussit ou ne laisse aucune trace.** Elle rend un résultat ou un motif de refus, sans rien afficher.

## Recettes

- **Ajouter un type d'élément** : une entrée dans `domain/item-types.ts`, son nom dans `messages/fr.ts`. Validation, recherche, fiche, formulaire et actions communes suivent. Un formulaire particulier s'ajoute dans `ui/editor/` et s'inscrit dans `ITEM_FORMS` (`Editor.tsx`).
- **Ajouter une relation** : un champ de genre `relation` dans le type qui la porte, ses deux noms dans `relationLabels`. L'autre sens est déduit ; seul « Liés » (`symmetric`) est enregistré aux deux bouts.
- **Ajouter une action** : une entrée dans un fichier de `commands/`. Elle devient aussitôt annulable et disponible pour un agent (`describeCommands`).
