# 006 — Version hébergée en ligne : retrouver son espace sur toute interface

- **Statut :** idée
- **Créé :** 2026-10-16
- **Vue concernée :** extension et données (les deux vues)
- **Lié à :** ticket 008 de la 0.x (connexion à Google Drive, qui pourrait aussi servir de stockage)

## Idée (formulation d'Harmonichts)

> Pouvoir connecter cet espace avec une version cloud hébergée en ligne, permettant de conserver la structure de son espace quelle que soit son interface.

## Comportement actuel (v0.5.0)

- Tout est stocké dans le navigateur (`chrome.storage.local`) : un autre navigateur, un autre poste ou un autre profil repart d'un espace vide.
- Seul moyen de transfert : Exporter / Importer un fichier JSON à la main.

## Questions à trancher

- **Que veut dire « toute interface » ?** Plusieurs navigateurs (Edge et Chrome), plusieurs postes, un téléphone, une simple page web consultable sans l'extension ? => **Toutes : il est sera nécessaire de mettre en place un système d'identification**. 
- **Lecture seule ailleurs, ou modification partout ?** Si on modifie sur deux appareils, comment résoudre les conflits (dernière modification gagnante, fusion par élément) ? => **Fusion**
- **Où héberger ?**
  - Synchronisation intégrée du navigateur (`chrome.storage.sync`) : gratuite, sans serveur, mais limitée (environ 100 Ko au total) et propre à un même navigateur et un même compte (Chrome ↔ Chrome, pas Chrome ↔ Edge).
  - Un fichier dans un stockage personnel existant (Google Drive, OneDrive, Dropbox, WebDAV) : pas de serveur à maintenir, accès par connexion OAuth.
  - Un petit serveur à soi (hébergeur, base de données, comptes) : le plus souple, mais à héberger, sécuriser et maintenir.
  - Un service tout fait (Firebase, Supabase…) : rapide à mettre en place, données chez un tiers.
- **Chiffrement :** les marque-pages doivent-ils être chiffrés avant de partir en ligne, pour que l'hébergeur ne puisse pas les lire ?
- **Partage :** un jour, partager un espace (ou une porte) avec quelqu'un d'autre, ou strictement personnel ?

## Points techniques connus

- Les positions de la vue Espace (`pos`) font déjà partie des données : synchroniser les données synchronise aussi la structure de l'espace.
- La page d'accueil sait déjà se mettre à jour quand les données changent (synchronisation entre onglets via `chrome.storage`) : une synchronisation distante pourrait s'y brancher.
- Une version « page web » sans extension n'aurait ni favicons ni accès aux favoris ; le reste du code (React / Three.js) est réutilisable tel quel.
- **Secrets :** identifiants de service et jetons jamais dans le dépôt ni dans une conversation (fichier local couvert par le `.gitignore`, le moment venu).
- **Poste professionnel :** si l'espace contient des liens de travail, le choix d'un hébergeur externe est à faire valider par l'IT.

## Décisions

- **Où héberger ?** 
  - Simple : Un fichier dans un stockage personnel existant (Google Drive, OneDrive, Dropbox, WebDAV) : pas de serveur à maintenir, accès par connexion OAuth.
  - Une version hébergé de l'interface sur un serveur 
- **Chiffrement :** On appliquera un chiffrement selon le type d'élément (non en général, oui pour les contacts) 
- **Partage :**  oui, on souhaite pouvoir partager un espace avec quelqu'un d'autres. 
- **Inteface :** Implémentation d'une interface de gestion de paramètres généraux. 

## Réalisation
