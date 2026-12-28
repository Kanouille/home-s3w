---
name: livrer-version
description: Change le numéro de version de Home S3W, met RELEASE.md à jour et produit les paquets Chrome, Edge et Firefox dans releases/. À utiliser quand Harmonichts demande une release, une version, un paquet ou un zip.
---

# Livrer une version

## Numéro

- **Bêta** (en cours) : `1.0.0-beta.N`. **Correctif** : sans nouvelle fonction. **Mineure** : nouvelle fonction. **Majeure** : décidée avec Harmonichts.
- Ne jamais réutiliser un numéro déjà livré : `npm run package` écraserait ses zips. Vérifier `releases/`.
- Le passage à `1.0.0` suit la liste de `discussion/004-publication.md`, et seulement à la demande.

## Étapes

1. `git status` : savoir ce qui entre dans la version.
2. Reporter le numéro partout :
   - `package.json` et `package-lock.json` (deux fois en tête de ce dernier) ;
   - `public/manifest.json` : pendant les bêtas, `version` = `0.99.N` et `version_name` = `1.0.0-beta.N` ;
   - `README.md`, ligne « Version d'essai ».
3. `RELEASE.md` : passer « À venir » sous le nouveau numéro, avec la date. Écrire pour quelqu'un qui utilise Home S3W ; préciser l'effet sur les données.
4. `npm run package` : vérifie, compile et zippe.
5. Contrôler les deux zips :

   ```sh
   for f in releases/HomeS3W.<version>*.zip; do
     unzip -tq "$f"; unzip -p "$f" manifest.json | grep -E '"(name|version|version_name|id)"'
     unzip -l "$f" | grep -iE 'exemple|\.map$|\.env' && echo 'à retirer'
   done
   ```

6. Rendre compte : fichiers, contenu, ce qui n'a pas été essayé.

Ni commit, ni étiquette git, ni dépôt sur une boutique sans demande. `releases/` est ignoré par git : les zips n'existent que sur le disque.
