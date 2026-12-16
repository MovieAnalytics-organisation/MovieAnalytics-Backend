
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

L'API TMDB est accessible gratuitement pour une utilisation non commerciale.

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

Les données brutes sont stockées dans la collection bronze
de la base bookmymovie dans MongoDB Atlas.

Le mécanisme d'upsert permet d'insérer les nouveaux films et de
mettre à jour les films existants sans créer de doublons.

L'identifiant TMDB est utilisé comme identifiant unique (_id).

Chaque document contient les champs suivants :

- _id : identifiant TMDB du film.
- type : sorte de document, toujours movie pour un film.
- raw : données brutes récupérées depuis l'API.
- fetchedAt : date et heure de récupération en UTC.
- runId : identifiant de l'exécution, actuellement non renseigné.

## 6. Volume et dates de collecte

- Objectif : au moins 100 000 films distincts.
- Test de collecte : 100 films distincts, sans doublon.
- Période des films collectés : 1990 à 2025.
- Volume dans MongoDB au 13 décembre 2026 : 333 305 films distincts dans bronze,
  333 259 dans silver après nettoyage.

Résultats de la dernière exécution :

- Films récupérés : 266 665.
- Films distincts : 266 219.
- Doublons détectés : 446.

L'objectif minimum de 100 000 films distincts a été atteint.

## 7. Gestion des erreurs et reprise

Une pause de 0,3 seconde est effectuée entre les requêtes.

En cas d'erreur HTTP 429, le script attend 10 secondes
avant de réessayer la requête. La collecte s'arrête après trois
erreurs 429 consécutives.

Le mécanisme d'upsert a permis de conserver les films déjà
enregistrés sans créer de doublons.

## 8. Limites des données

- Certains films peuvent contenir des informations manquantes.
- Certains films possèdent peu ou aucun vote.
- Les notes et la popularité peuvent évoluer dans le temps.
- - Les résultats sont triés par popularité par défaut. La   limite de 500 pages par année peut donc favoriser les films   populaires.
- Les résultats représentent les données disponibles sur TMDB
  et non l'ensemble des films existants.
