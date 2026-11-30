
# Sources des données - MovieAnalytics

## 1. Source des données

Les données utilisées dans notre projet proviennent de The Movie Database
(TMDB), une base de données en ligne contenant des informations sur les films.

- Site officiel : https://www.themoviedb.org
- Documentation : https://developer.themoviedb.org
- Type de source : API REST
- Format des données : JSON
- Version de l'API : 3

## 2. Conditions de réutilisation

L'API TMDB est accessible gratuitement pour une utilisation.

MovieAnalytics est un projet scolaire sans objectif commercial.

L'application devra afficher le logo officiel TMDB ainsi que la mention :

"This product uses the TMDB API but is not endorsed or certified by TMDB."

Référence : https://developer.themoviedb.org/docs/faq

## 3. Méthode de collecte

La collecte est réalisée avec Python et la bibliothèque requests.

Endpoint utilisé :

GET https://api.themoviedb.org/3/discover/movie

Paramètres utilisés :

- api_key : clé API TMDB
- language : fr-CA
- primary_release_year : année de sortie
- page : numéro de page

La collecte couvre les films sortis entre 1990 et 2025.
Les requêtes sont réparties par année et par page.

La clé API est conservée dans la variable d'environnement TMDB_API_KEY.

## 4. Principaux champs collectés

| Champ | Description |
|---|---|
| id | Identifiant unique du film |
| title | Titre du film |
| original_title | Titre original |
| original_language | Langue originale |
| release_date | Date de sortie |
| genre_ids | Identifiants des genres |
| popularity | Indicateur de popularité |
| vote_average | Note moyenne |
| vote_count | Nombre de votes |
| overview | Description du film |
| poster_path | Chemin de l'affiche |

## 5. Stockage et unicité

Chaque observation correspond à un film identifié par son identifiant TMDB.

Les données brutes seront stockées dans la collection movies_bronze
de MongoDB.

Le mécanisme d'upsert permettra d'insérer les nouveaux films et de
mettre à jour les films existants sans créer de doublons.

## 6. Volume et dates de collecte

- Objectif : au moins 100 000 films distincts.
- Test de collecte : 100 films distincts, sans doublon.
- Date du test : 29 novembre 2026.
- Volume final dans MongoDB : à compléter.
- Date de collecte finale : à compléter.

## 7. Gestion des erreurs et reprise

Une pause de 0,3 seconde est effectuée entre les requêtes.

En cas d'erreur HTTP 429, le mécanisme prévu attend 10 secondes
avant de réessayer la requête. La collecte s'arrête après trois
erreurs 429 consécutives.

La reprise prévue consiste à relancer le script de collecte.
L'upsert permettra d'éviter les doublons dans MongoDB.

## 8. Limites des données

- Certains films peuvent contenir des informations manquantes.
- Certains films possèdent peu ou aucun vote.
- Les notes et la popularité peuvent évoluer dans le temps.
- La limite de 500 pages par année peut réduire la représentativité
  des films collectés.
- Les résultats représentent les données disponibles sur TMDB
  et non l'ensemble des films existants.
