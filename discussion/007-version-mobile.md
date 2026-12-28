# 007 — Version mobile

- **Statut :** idée
- **Créé :** 2026-10-16
- **Vue concernée :** les deux
- **Lié à :** [006](006-synchronisation-cloud.md) (retrouver son espace sur toute interface) — une version mobile n'a d'intérêt qu'avec des données partagées avec le poste

## Idée (formulation d'Harmonichts)

> Pouvoir adapter cette extension à une version mobile.

## Questions à trancher

- **Sur quel téléphone ?** Android, iPhone, les deux ?
- **Quelle forme ?**
  - **Extension mobile**, comme sur le poste — mais peu de navigateurs mobiles l'acceptent (voir ci-dessous).
  - **Application web installable (PWA)** : une page web qu'on ajoute à l'écran d'accueil et qui s'ouvre comme une application. Fonctionne sur Android et iPhone, sans boutique d'applications ; ne remplace pas la page « Nouvel onglet » du navigateur.
  - **Application native** (boutiques Google / Apple) : la plus intégrée, la plus lourde à produire et à publier.
- **Même usage que sur le poste,** ou usage réduit (consulter et ouvrir ses liens, ajouter la page en cours via le menu « Partager » du téléphone) ?
- **Quelle vue sur petit écran ?** La vue Espace en 3D, la vue couloir, ou une vue mobile dédiée (liste par groupe) ?
- **Gestes tactiles :** la vue Espace utilise Maj + glisser pour changer de niveau et le clic droit pour décaler la caméra ; il faut leurs équivalents au doigt (deux doigts, appui long…).

## Points techniques connus (à revérifier au moment de l'affinage — l'offre change)

- **Chrome Android et Safari / Chrome iPhone** n'acceptent pas les extensions Chrome comme celle-ci.
- **Firefox Android** accepte des extensions, mais ne permet pas de remplacer la page « Nouvel onglet » à ma connaissance.
- **Edge Android** a ouvert une liste restreinte d'extensions ; le chargement d'une extension personnelle y est à vérifier.
- **Safari (iPhone)** accepte des extensions web, mais seulement empaquetées dans une application (Xcode, compte développeur Apple).
- **Base réutilisable :** l'interface React et la scène Three.js tournent dans un navigateur mobile ; le stockage (`chrome.storage`), les favicons et l'accès aux favoris sont propres à l'extension et devront être remplacés (`localStorage`, synchronisation du ticket 006, favicons récupérées autrement).
-  la vue Espace masque déjà son aide sur petit écran.

## Décisions

- **Sur quel téléphone ?** Toute type. 
- **Quelle forme ?** 
  - Application web installable (PWA) (si l'utilisateur dispose d'un hébergement)
  - **Application native** pour faciliter le partage de contenu vers son espace uniquement. 
- **Même usage que sur le poste**
- **Quelle vue sur petit écran ?** Vue Espace en 3D
- **Gestes tactiles :** à définir

## Réalisation
