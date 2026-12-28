# Versions de Home S3W

Toutes les évolutions du projet, de la première page de marque-pages à la réécriture en cours.

- **Version en cours :** 1.0.0-beta.2 (28/12/2026), à l'essai.
- **Version de tous les jours :** 0.29.0 (23/12/2026).

Le projet s'est appelé *MarquePages* jusqu'au 19/12/2026 ; ses paquets, *S3WHome* puis *Homepage*, puis *Seuil* jusqu'au 28/12/2026. Il s'appelle désormais *Home S3W* ; la 0.x garde le nom *Seuil*.

**Numérotation** `MAJEURE.MINEURE.CORRECTIF` : un correctif ajuste l'existant, une mineure ajoute une fonction, une majeure se décide avec Harmonichts.

**Tickets :** ceux de la 1.0 sont dans [discussion/](discussion/README.md). Ceux de la 0.x, notés « 0.x-NNN », sont restés avec son code dans le dépôt d'origine. Les deux numérotations sont distinctes.

## À venir

| Objectif | Ticket |
|---|---|
| Passage à 1.0.0, après l'essai en parallèle de la 0.29 | [004](discussion/004-publication.md) |
| Synchronisation et version hébergée | [006](discussion/006-synchronisation-cloud.md) |
| Version mobile | [007](discussion/007-version-mobile.md) |

Idées de la 0.x non reprises en ticket ici : glisser un élément sur une porte (0.x-003), connexion à Google Drive et aux réseaux sociaux (0.x-008), suite de la personnalisation des icônes et des portes (0.x-012).

---

# Home S3W 1.0 — réécriture

Cœur neuf, rendu 3D repris de la 0.29. Pendant les bêtas, l'extension s'appelle « Home S3W 1.0 (essai) » (« Seuil 1.0 (essai) » jusqu'à la beta.2), porte le numéro 0.99.x et s'installe à côté de la 0.29 sans la remplacer.

## À venir (prochaine bêta)

- **Seuil devient Home S3W** ([009](discussion/009-renommage-home-s3w.md)) : nom de l'extension, interface, paquets et fichiers de sauvegarde.
- **Données :** rien ne change. Les sauvegardes existantes s'ouvrent telles quelles.

## 1.0.0-beta.2 — 28/12/2026

*Numéro affiché : 0.99.2.*

- **Navigation à pied** ([008](discussion/008-navigation-a-pied.md)) : chaque lieu se visite en vue d'ensemble ou à la première personne. Bouton rond en bas à droite, ou touche V.
  - Clavier (ZQSD, flèches, Maj pour aller plus vite), glisser pour regarder, clic au sol pour s'y rendre, molette pour avancer.
  - Les cubes arrêtent, les marches d'un demi-niveau au plus se montent, les cubes creux se traversent.
  - « Recentrer » ramène au départ ; « Départ ici » en choisit un autre, par lieu et par vue.
  - Revenir dans un lieu y reprend la dernière position.
- **Cubes de décor** ([005](discussion/005-cubes-de-structure.md)) : murs, estrades, étagères, volumes translucides.
  - Huit formes, dimensions, couleur, image et opacité ; position au quart de case.
  - Les objets se posent dessus ou s'accrochent à leurs côtés. Déplacer ou supprimer un cube laisse les objets en place.
- **Données :** champs facultatifs de plus (vue et départ d'un lieu, appui d'un objet). Les sauvegardes de la beta.1 s'ouvrent telles quelles. La dernière position reste dans le navigateur, hors des sauvegardes.
- **Limites :** un cube arrondi bloque comme la boîte qui l'entoure ; le clic au sol va tout droit ; les parties transparentes d'une image posée sur un cube s'affichent en noir.

## 1.0.0-beta.1 — 23/12/2026

*Numéro affiché : 0.99.1.* Première version d'essai. Par rapport à la 0.29 :

- **Nouveau cœur** ([001](discussion/001-choix-de-depart.md)) : chaque objet a un identifiant stable, chaque action est une commande annulable, les images sont rangées hors du document. Prévu pour qu'un agent puisse s'en servir.
- **Alias et raccourcis :** un même objet peut être présent à plusieurs endroits. L'alias est l'objet lui-même ; le raccourci n'est qu'un renvoi.
- **L'Accueil accepte des éléments**, plus seulement des portes.
- **Sélection multiple** ([002](discussion/002-selection-et-tags.md)) : Ctrl + clic ou zone, puis une barre d'actions. Le clic du milieu ouvre dans un nouvel onglet.
- **Tags et thésaurus** (002) : synonymes, termes plus larges, plus précis et associés. Chaque terme s'ouvre comme un lieu ; une porte « Tags » est à l'Accueil.
- **Notes en markdown** ([003](discussion/003-notes-et-fiches.md)) : mise en forme pendant la frappe, affichage « Texte brut » au choix.
- **Fiches typées et relations** (003) : contact, événement, lieu géographique, et une fiche pour les liens, flux et images. Les relations sont cliquables et tracées dans la scène.
- **Contacts et agendas** ([004](discussion/004-publication.md)) : import et export vCard et iCalendar.
- **Publication** (004) : licence MIT, guide de contribution, paquets Chrome, Edge et Firefox.
- **Données :** les sauvegardes de la 0.29 se restaurent et sont converties ; les données 0.x ne sont jamais effacées. La couleur calculée d'un lieu sans couleur choisie change à la conversion, puis reste stable.

---

# Seuil 0.x

## 0.29.0 — 23/12/2026

- **Nouveaux lieux de 9 × 9 cases et 3 niveaux** (0.x-034), Accueil compris au premier lancement. Les lieux existants gardent 15 × 19 × 5.
- Un lieu plein s'agrandit de lui-même, sauf si ses dimensions ont été réglées à la main.

## 0.28.0 — 23/12/2026

- **Envoyer des éléments du panier vers un autre lieu** (0.x-033), choisi dans une liste filtrable, sans y aller.
- Sélection de cartes dans le panier : clic, Maj + clic, Espace.

## 0.27.2 — 21/12/2026

- **Champ « Emplacement »** pour les portes et les lieux (0.x-032) : les ranger ailleurs avec tout leur contenu.

## 0.27.1 — 21/12/2026

- Nom de l'élément survolé déplacé en bas à gauche, dans une zone fixe (0.x-032).

## 0.27.0 — 21/12/2026

- **Refonte des menus** (0.x-032) : fil d'Ariane en haut à gauche, date et aide en bas à gauche, bouton d'action en bas à droite.
- **Volet de modification** à gauche, en trois onglets (Caractéristiques, Apparence, Forme), avec aperçu en direct et enregistrement en une fois.
- « Éditer au clic » actif par défaut en mode Modifier ; la zone de sélection devient un outil.

## 0.26.0 — 20/12/2026

- **Captures et icônes enregistrées** (0.x-027) : le bouton du navigateur garde une capture et l'icône de la page rangée.
- Récupération à la demande de l'icône et de l'aperçu des liens existants ; aperçu en vignette au survol.
- **Données :** champs facultatifs, inclus dans l'export.

## 0.25.0 — 20/12/2026

- **Éléments riches** (0.x-005) : flux RSS et Atom, intégrations web, notes. Un écran 3D montre un aperçu, le contenu s'ouvre au clic.
- Les scripts d'une intégration tournent dans une page isolée. Sous Firefox, seuls les cadres s'affichent.
- Accès aux sites demandé un par un, à l'enregistrement d'un flux.
- Correction : modifier un lien par sa fiche ne perd plus sa forme.

## 0.24.0 — 20/12/2026

- **Portes superposables** (0.x-031) : une porte n'occupe que les niveaux de sa hauteur, avec une plateforme dessous quand elle est en hauteur.

## 0.23.0 — 20/12/2026

- **Formes** (0.x-030, en partie 0.x-012) : huit volumes pour les liens, six contours pour les portes et photos, cinq pour le sol des lieux.

## 0.22.0 — 19/12/2026

- **Import de l'historique sur une période choisie** (0.x-029), une porte par site, avec rappel du dernier import.

## 0.21.0 — 19/12/2026

- **Couleur des lieux** (0.x-028) : une vraie couleur à la place du curseur de teinte, héritée, avec l'option de teinter les éléments.

## 0.20.0 — 19/12/2026

- **Exporter un seul lieu, importer un lieu sans rien remplacer** (0.x-026) : il devient une porte du lieu affiché.

## 0.19.0 — 19/12/2026

- **Apparence des liens, photos et portes** (0.x-025, en partie 0.x-012) : couleur et image associée.

## 0.18.0 — 19/12/2026

- **Panier en bas de l'écran** (0.x-024) : retrait au survol, dépôt par glisser vers la scène ou dans une porte.

## 0.17.0 — 19/12/2026

- **Suppression de la vue couloir** (0.x-023) : l'Espace devient la seule vue. L'ordre des groupes n'a plus de commande ; une porte se place sur le damier.

## 0.16.1 — 19/12/2026

- **MarquePages devient Seuil.** Clés de stockage et identifiant Firefox inchangés, pour garder les données.
- Sous Chrome et Edge, le dossier chargé change : exporter une sauvegarde avant, la restaurer après.

## 0.16.0 — 19/12/2026

- **Refonte de l'interface** (0.x-022) : barre du haut commune, clic droit sur chaque élément, couper et coller, Suppr, palette Ctrl+K, fenêtre des raccourcis, guide au premier lancement.

## 0.15.1 — 14/12/2026

- **Version Firefox** (142 au minimum). Les liens y montrent l'initiale du titre, faute d'accès aux icônes des sites.

## 0.15.0 — 10/12/2026

- **Traversée progressive des portes** (0.x-021) : un vol de 0,5 à 1 s, avec accélération et décélération.

## 0.14.0 — 10/12/2026

- **Un décor par lieu** (0.x-011) : 12 décors 3D, avec teinte et mode clair ou sombre, hérités du lieu parent.
- **Menu Lieu** : nom, apparence, dimensions.
- Une porte ne montre le lieu suivant qu'au survol.

## 0.13.0 — 08/12/2026

- **Bouton du navigateur** (0.x-004), ou Alt+Maj+M : ranger la page en cours dans le lieu choisi. Permission `activeTab` ajoutée.

## 0.12.1 — 06/12/2026

- Traversée des portes en 0,15 s environ (0.x-020), remplacée par la 0.15.0.

## 0.12.0 — 06/12/2026

- **Porte de retour** au fond à gauche, déplaçable et orientable (0.x-019).

## 0.11.0 — 21/11/2026

- **Redimensionner** portes, liens et photos, de ×0,25 à ×4, et régler les dimensions de chaque lieu (0.x-018).

## 0.10.1 — 08/11/2026

- La zone de sélection se trace au clic gauche (0.x-017).

## 0.10.0 — 08/11/2026

- **Zone de sélection** (0.x-017) : les éléments encadrés vont au panier.

## 0.9.0 — 07/11/2026

- **Pivoter les portes** avec Alt + glisser (0.x-016).

## 0.8.1 — 07/11/2026

- Ajout de photos par lot ou par dossier, 200 au plus (0.x-015).

## 0.8.0 — 07/11/2026

- **Photos** comme éléments de l'espace, à l'essai (0.x-015).

## 0.7.1 — 06/11/2026

- Changer de niveau avec Page ↑ et Page ↓ pendant le glisser (0.x-014).

## 0.7.0 — 06/11/2026

- **Menus et outils du curseur, panier** (0.x-013).
- **Annuler et rétablir**, 40 pas.
- Sous-groupes sans limite de profondeur. **Données :** une version antérieure perd les niveaux profonds.

## 0.6.0 — 16/10/2026

- **Ajout à la volée** de liens et de groupes (0.x-001).
- **Import de l'historique** de navigation (0.x-002).

## 0.5.0 — 16/10/2026

- **Vue Espace**, d'après les prototypes Pacline : objets 3D sur un damier à 5 niveaux, portes entre les lieux. Elle s'ajoute à la vue couloir.

## 0.4.0 — 11/10/2026

- **Réécriture** en Vite, React, TypeScript et Three.js : groupes disposés en profondeur. L'extension à charger devient `dist/`.

## 0.3.1 — 11/10/2026

- Bouton « Tout supprimer ». Dernière version sans framework.

## 0.3.0 — 11/10/2026

- Un niveau de sous-groupes ; import des favoris par dossiers ; glisser-déposer entre groupes.

## 0.2.0 — 11/10/2026

- Import des favoris du navigateur ; barre de recherche.

## 0.1.0 — 11/10/2026

- **Première version :** une extension qui remplace la page Nouvel onglet par des groupes de marque-pages, avec glisser-déposer, export et import.
