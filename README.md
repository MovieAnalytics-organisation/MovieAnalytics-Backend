# BookMyMovie

> Projet final — 420-514 Collecte et interprétation des données (Automne 2026), Cégep Marie-Victorin
> Service de collecte, traitement et stockage de données avec une API RESTful

BookMyMovie aide les gens à **trouver le bon film**. L'API permet de trier, filtrer et rechercher des centaines de milliers de films, et de consulter des statistiques sur le cinéma. Les films à l'affiche, les recommandations et « Ma liste » étaient prévus, mais ne sont pas réalisés dans la version remise (voir la section 18).

Les données viennent de l'API de **TMDB** (The Movie Database). Elles sont collectées automatiquement, stockées dans MongoDB, nettoyées et analysées avec Python (Bronze → Silver → Gold), puis exposées par une API REST NestJS sécurisée.

---

## Table des matières

1. [Fonctionnalités](#1-fonctionnalités)
2. [Public cible](#2-public-cible)
3. [Source des données](#3-source-des-données)
4. [Architecture](#4-architecture)
5. [Structure du dépôt](#5-structure-du-dépôt)
6. [Modèle de données MongoDB](#6-modèle-de-données-mongodb)
7. [Pipeline Bronze → Silver → Gold](#7-pipeline-bronze--silver--gold)
8. [Questions d'analyse](#8-questions-danalyse)
9. [Recommandations (apprentissage machine)](#9-recommandations-apprentissage-machine)
10. [Déclenchement automatique](#10-déclenchement-automatique)
11. [API REST](#11-api-rest)
12. [Sécurité](#12-sécurité)
13. [Application cliente](#13-application-cliente)
14. [Installation et configuration](#14-installation-et-configuration)
15. [Tests](#15-tests)
16. [Déploiement](#16-déploiement)
17. [Limites et biais](#17-limites-et-biais)
18. [Feuille de route](#18-feuille-de-route)
19. [Crédits et licence des données](#19-crédits-et-licence-des-données)
20. [Livrables de la remise](#20-livrables-de-la-remise)

---

## 1. Fonctionnalités

### Côté utilisateur
- **Catalogue** trié et filtré : genre, année, note, nombre de votes, langue, avec pagination côté serveur.
- **Recherche** par titre.
- **Fiche d'un film** : titre, résumé, affiche, genres, date de sortie, note et popularité.
- **Statistiques** : indicateurs et données des graphiques issus de la couche Gold (routes `/stats`).
- **Compte** : inscription, connexion et profil.

Non réalisé dans la version remise : films **à l'affiche**, **bientôt en salle** et **tendances du jour** ; recommandations **« Tu aimeras aussi »** ; **Ma liste**.

### Côté administrateur
- Lancement manuel de la collecte et du traitement, avec suivi de la réussite ou de l'échec.
- Historique des exécutions du pipeline.
- Gestion des films (ajouter, corriger, supprimer), puis relance du traitement.
- 3 indicateurs et 3 graphiques de fonctionnement.

---

## 2. Public cible

| Public | Utilisation |
|---|---|
| Cinéphiles et grand public | Chercher et filtrer des films, consulter leur fiche |
| Personnes curieuses du marché du cinéma (étudiants, petits producteurs) | Consulter les statistiques par genre et par langue, et le lien entre popularité et note |
| Administrateur | Surveiller la collecte, lancer le pipeline, gérer les films |

---

## 3. Source des données

| Élément | Détail |
|---|---|
| Fournisseur | [TMDB — The Movie Database](https://www.themoviedb.org/) |
| Documentation | https://developer.themoviedb.org/reference |
| Accès | API REST JSON, jeton (Read Access Token) dans l'en-tête `Authorization: Bearer` |
| Conditions | Gratuit pour un usage non commercial, avec attribution à TMDB |
| Limite | Environ 40 requêtes par seconde, pas de limite quotidienne |
| Temps réel ? | Non : collecte **périodique** (chaque nuit, si la tâche automatique est activée) |
| Volume collecté | **333 305 films** dans `bronze` (seuil de l'énoncé : 100 000) |
| Observation | **1 observation = 1 film**, identifié par son ID TMDB (unique) |

### Routes TMDB utilisées

| Route | Usage |
|---|---|
| `GET /discover/movie` | Collecte des films, année par année (1990 à 2025, ou l'année en cours en mode rapide) |
| `GET /genre/movie/list` | Nom des genres |

Routes prévues, non utilisées dans la version remise :

| Route | Usage |
|---|---|
| `GET /movie/{id}?append_to_response=credits,keywords,release_dates` | Détail complet d'un film en un seul appel |
| `GET /movie/changes` | Films modifiés dans les dernières 24 h |
| `GET /movie/now_playing?region=CA` | Films à l'affiche au Canada |
| `GET /movie/upcoming?region=CA` | Films à venir au Canada |
| `GET /trending/movie/day` | Tendances du jour |
| `GET /movie/{id}/recommendations` | Uniquement pour **valider** notre modèle (pas affiché) |

### Unicité et doublons
- `_id` d'un film dans `bronze` = ID TMDB → insertion en **upsert**, un film n'est jamais compté deux fois.
- Les listes quotidiennes (à l'affiche, bientôt, tendances) ne comptent pas dans le seuil : elles ont un autre `type` que les films (voir la section 6).

### Reprise
Un export `mongodump` de la couche Bronze est conservé pour reconstruire la base si TMDB devient indisponible.

---

## 4. Architecture

```
TMDB API
   │  import initial (une fois) + chaque nuit : changes, now_playing, upcoming, trending
   ▼
Collecte (NestJS, cron)  ──►  Bronze (MongoDB, JSON brut)
                                   │
                                   ▼
                          Pipeline Python (pandas, NumPy, scikit-learn)
                                   │
                                   ▼
                          Silver + Gold (MongoDB)
                          (films nettoyés, statistiques)
                                   │
                                   ▼
                          API REST NestJS (/api/v1, JWT, rôles user/admin)
                                   │
                    ┌──────────────┴──────────────┐
                    ▼                             ▼
          Site utilisateur (React)          Tableau admin (React)
                                            bouton « Lancer » ──► pipeline
```

### Patrons de conception
- **Architecture en modules NestJS** : chaque domaine (films, listes, stats, auth…) a son module, son contrôleur, son service et ses DTO.
- **Injection de dépendances** (NestJS) pour les services et les accès MongoDB.
- **Repository / Service** : la logique métier est dans les services, les contrôleurs ne font que recevoir et répondre.
- **Guards** pour l'authentification et les rôles, **pipes** pour la validation, **filtres d'exception** pour les erreurs structurées.
- **Médaillon (Bronze / Silver / Gold)** pour le traitement des données.

---

## 5. Structure du dépôt

```
bookmymovie/
├── src/                        # Serveur NestJS + TypeScript
│   ├── main.ts                 # démarrage de l'application
│   ├── configure-app.ts        # préfixe /api, versionnement, validation, filtres
│   ├── configure-swagger.ts    # documentation OpenAPI
│   ├── app.module.ts           # configuration, connexion MongoDB, modules
│   ├── config/                 # configuration typée (base de données, sécurité)
│   ├── common/                 # filtre d'erreurs, journal des requêtes, décorateurs, DTO communs
│   ├── health/                 # route d'état de l'API
│   ├── collect/                # schémas de la collection bronze
│   ├── movies/                 # films (silver) : filtres, tris, recherche, gestion
│   ├── lists/                  # schéma des listes du jour (silver), sans route
│   ├── stats/                  # lecture de la collection gold
│   ├── users/                  # comptes utilisateurs
│   ├── pipeline/               # exécution du Python, suivi pipeline_runs
│   │   ├── bronze.py           # TMDB → bronze
│   │   ├── silver.py           # bronze → silver
│   │   ├── gold.py             # silver → gold
│   │   └── requirements.txt    # paquets Python
│   ├── auth/                   # connexion, JWT et guards (JWT global, rôles) ; l'inscription passe par users/
│   └── admin/                  # lancement manuel du pipeline
├── pipeline/
│   ├── run.py                  # point d'entrée appelé par NestJS
│   └── test_run.py             # petit script utilisé par les tests
├── scripts/
│   ├── migrate-collections.ts  # migration terminée, ne pas relancer (section 6)
│   └── generate-openapi.ts     # export du document OpenAPI (sans MongoDB)
├── test/
│   ├── security/ movies/ stats/ pipeline/ migration/   # tests e2e (Jest + Supertest)
│   ├── load/                   # tests de charge k6 et leurs résultats
│   ├── postman/                # collection Postman et environnement (Newman)
│   └── seeds/                  # données de test pour Newman (MongoDB local)
├── docs/
│   ├── remise/                 # livrables de la remise (section 20)
│   ├── analyses-biais-limites.md
│   ├── contrat-api.md
│   ├── sources-donnees.md
│   └── tests-regression-newman.md
├── .github/workflows/          # CI GitHub Actions (backend-ci.yml, newman-regression.yml)
├── Dockerfile                  # image Node 24 + Python 3
├── package.json
├── .env.example
├── .env.test.example
└── README.md
```

Hors de ce dépôt : `client/` (application React, déployée sur Render). Non réalisé : notebook d'analyse exploratoire, `recommend.py` et `evaluate.py` (recommandations).

---

## 6. Modèle de données MongoDB

La base `bookmymovie` contient **5 collections**.

| Collection | Rôle | Écrite par | Lue par |
|---|---|---|---|
| `bronze` | Données brutes de TMDB, gardées telles quelles | `bronze.py` | `silver.py` |
| `silver` | Films nettoyés, utilisés par le catalogue | `silver.py`, API (routes admin de `/movies`) | `gold.py`, API (`/movies`, et `/stats` avec des filtres) |
| `gold` | Résultats d'analyse déjà calculés | `gold.py` | API (`/stats`) |
| `users` | Comptes (champ `movieIds` prévu pour « Ma liste », sans route) | API | API |
| `pipeline_runs` | Journal des exécutions du pipeline | API | API (`/admin`) |

Volumes au 13 décembre 2026 : 333 305 films dans `bronze`, 333 259 films dans `silver` et 195 documents dans `gold`.

### Pourquoi une collection par couche

Le projet suit l'architecture médaillon : chaque couche a sa collection, et une couche se recalcule à partir de la précédente. Si une règle de nettoyage change, on relance `silver.py` puis `gold.py`, sans refaire la collecte TMDB.

`pipeline_runs` reste à part, car c'est un journal technique et non une donnée de films. Un document y décrit une exécution (dates, durée, statut, erreurs), et il est créé même si la collecte échoue.

### Le champ `type`

Une même collection peut contenir plusieurs sortes de documents. Le champ `type`, obligatoire dans `bronze`, `silver` et `gold`, indique laquelle.

| Collection | `type` | Contenu |
|---|---|---|
| `bronze` | `movie` | Un film brut |
| `bronze` | `now_playing`, `upcoming`, `trending` | Une page brute d'une liste du jour |
| `silver` | `movie` | Un film nettoyé |
| `silver` | `now_playing`, `upcoming`, `trending` | Un film dans une liste du jour |
| `gold` | `genre` | Statistiques d'un genre |
| `gold` | `language` | Statistiques d'une langue |
| `gold` | `popularity_rating` | Corrélation entre popularité et note, pour tous les films ou pour un genre |
| `gold` | `kpis` | Indicateurs du tableau de bord (un seul document) |

Les listes du jour sont prévues dans les schémas, mais aucun script ne les remplit encore.

Chaque requête sur ces trois collections doit filtrer sur `type`, dans l'API comme en Python. Sans ce filtre, on mélangerait par exemple des films et des listes du jour. Le champ `type` de `pipeline_runs` est différent : il indique le mode d'exécution (`full` ou `quick`, voir la section 10).

### Discriminateurs Mongoose

Dans l'API, chaque collection partagée a un schéma de base (`Bronze`, `Silver`, `Gold`) avec `discriminatorKey: 'type'`. Chaque valeur de `type` a ensuite son propre schéma, donc ses propres champs et sa propre validation. Par exemple, un document `genre` doit avoir un champ `genre`, et un document `language` un champ `language`.

Les scripts Python n'utilisent pas Mongoose : ils écrivent eux-mêmes le champ `type` et ne passent pas par cette validation.

La connexion est configurée dans `src/app.module.ts` (`MongooseModule.forRootAsync`, URI lue depuis `MONGODB_URI` par `src/config/database.config.ts`). Les schémas se trouvent dans le dossier `schemas/` de chaque module (`collect`, `movies`, `lists`, `stats`, `users`, `pipeline`).

### Exemples de documents

**`bronze`, type `movie`** — un document par film (compte pour le seuil des 100 000)
```json
{
  "_id": 1726,
  "type": "movie",
  "raw": { "...": "réponse TMDB" },
  "fetchedAt": "2026-12-04T03:00:00Z",
  "runId": null
}
```
`runId` contient l'identifiant de l'exécution (`pipeline_runs`) qui a collecté le film. Il vaut `null` si le film n'a pas été collecté par une exécution lancée depuis l'API. `bronze.py` l'enregistre en texte, alors que le schéma Mongoose prévoit un `ObjectId` : il faudra l'uniformiser avant d'utiliser cette référence dans l'API.

**`silver`, type `movie`** (valeurs d'exemple)
```json
{
  "_id": 1726,
  "type": "movie",
  "title": "Iron Man",
  "releaseDate": "2008-04-30T00:00:00Z",
  "year": 2008,
  "decade": 2000,
  "genres": ["Action", "Science-Fiction", "Aventure"],
  "language": "en",
  "voteAverage": 7.669,
  "voteCount": 27000,
  "popularity": 25.1,
  "posterPath": "/abc.jpg",
  "updatedAt": "2026-12-04T03:12:00Z"
}
```
Le schéma prévoit aussi `runtime`, `keywords`, `director`, `cast`, `certificationCA`, `budget`, `revenue`, `roi` et `recommendations`. Le pipeline ne les remplit pas encore. Le champ `isManual` est expliqué plus bas.

**`gold`**

| `type` | Champs |
|---|---|
| `genre` | `genre`, `movieCount`, `averageRating`, `medianRating`, `ratedMovieCount`, `minVotes`, `totalVotes`, `averagePopularity`, `updatedAt` |
| `language` | `language`, `movieCount`, `wellRatedCount`, `percentage` |
| `popularity_rating` | `genre` (`null` pour tous les films), `minVotes`, `correlation` (`pearson`, `spearman`, `n`), `data` (échantillon de points), `maxSampleSize`, `updatedAt` |
| `kpis` | `totalMovies`, `ratedMovies`, `averageRating`, `topGenre`, `mostRepresentedGenre`, `topRatedLanguage`, `nowPlayingCount`, `nowPlayingDate`, `parameters`, `updatedAt` |

**`users` et `pipeline_runs`**

| Collection | Champs |
|---|---|
| `users` | `email`, `passwordHash` (bcrypt, jamais renvoyé), `role` (`user` / `admin`), `movieIds`, `createdAt` |
| `pipeline_runs` | Voir la [section 10](#suivi-des-exécutions-dans-pipeline_runs) |

### « Ma liste » dans `users`

Les films gardés par un utilisateur sont une simple liste d'ID TMDB, `movieIds`, dans son document `users`. Elle est vide par défaut et limitée à **500 films** (`MAX_SAVED_MOVIES`). La liste reste petite et n'appartient qu'à un seul compte : une collection séparée n'apporterait rien.

**Pour la future route « Ma liste »** : Mongoose vérifie la limite de 500 à la création du compte et avec `save()`, mais **pas** avec `$push` ni `$addToSet`. La route d'ajout devra donc vérifier la limite elle-même. `$addToSet` évite les doublons, contrairement à `$push`.

### Films ajoutés ou modifiés à la main

Quand un admin ajoute ou modifie un film, l'API met `isManual: true`. `silver.py` ne touche jamais à ces films, pour ne pas effacer le travail de l'admin. En contrepartie, un film modifié à la main ne reçoit plus les nouvelles notes ni la nouvelle popularité de TMDB.

La suppression n'est pas protégée : un film supprimé par un admin, mais toujours présent dans `bronze`, est recréé au prochain passage de `silver.py`.

### Documents imbriqués ou références

| Donnée | Choix | Pourquoi |
|---|---|---|
| `genres` dans un film de `silver` | **Imbriqué** | Petite liste, toujours lue avec le film. Un index sur `genres` suffit pour filtrer. |
| `movieIds` dans `users` | **Liste imbriquée** de références vers `silver` | La liste est limitée à 500 ID. On garde l'ID et non une copie du film, qui serait vite périmée. |
| `movieId` d'une liste du jour → film de `silver` | **Référence** | L'historique grossit chaque jour ; l'imbriquer ferait grossir chaque film sans limite. |
| `runId` d'un film de `bronze` → `pipeline_runs` | **Référence** | Permet de retrouver les films collectés par une exécution ; le mode rapide s'en sert. |

### Index

MongoDB crée toujours un index unique sur `_id`. Pour les films, `_id` est l'ID TMDB : un film ne peut donc pas être en double. Les autres index sont déclarés dans les schémas :

| Collection | Index | Unique | Limité à (`type`) |
|---|---|---|---|
| `bronze` | `runId` | Non | `movie` |
| `bronze` | `fetchedAt` (décroissant) | Non | `movie` |
| `bronze` | `type`, `date`, `region`, `page` | Oui | Listes du jour |
| `silver` | `genres` | Non | `movie` |
| `silver` | `year` | Non | `movie` |
| `silver` | `language` | Non | `movie` |
| `silver` | `voteAverage` (décroissant) | Non | `movie` |
| `silver` | `voteCount` (décroissant) | Non | `movie` |
| `silver` | `popularity` (décroissant) | Non | `movie` |
| `silver` | `releaseDate` (décroissant) | Non | `movie` |
| `silver` | `title` (texte, pour la recherche) | Non | `movie` |
| `silver` | `type`, `movieId`, `date` | Oui | Listes du jour |
| `silver` | `type`, `date` | Non | Listes du jour |
| `gold` | `type`, `genre` | Oui | `genre` |
| `gold` | `type`, `language` | Oui | `language` |
| `gold` | `type`, `genre`, `minVotes` | Oui | `popularity_rating` |
| `gold` | `type` | Oui | `kpis` |
| `users` | `email` | Oui | – |
| `pipeline_runs` | `startedAt` (décroissant) | Non | – |

Les index de `bronze`, `silver` et `gold` sont **partiels** : ils ne couvrent que les documents du `type` indiqué. Cela a deux avantages :
- une règle d'unicité ne bloque pas les autres sortes de documents (par exemple, un seul document `kpis`, mais plusieurs documents `genre`) ;
- les index prennent moins de place.

MongoDB n'utilise un index partiel que si la requête filtre aussi sur `type`. C'est une raison de plus de toujours mettre ce filtre.

Mongoose crée les index au démarrage de l'API, sauf si `NODE_ENV` vaut `production`.

### Migration

Avant le 13 décembre 2026, les données étaient réparties dans une collection par sorte de document. Le script `scripts/migrate-collections.ts` les a regroupées dans le modèle décrit ici.

- **Sauvegarde** : une copie complète a été faite avec `mongodump` avant la migration.
- **Simulation** : par défaut, le script vérifie tout et affiche ce qu'il ferait, sans rien écrire. Il n'écrit qu'avec l'option `--apply`.
- **Renommage de Bronze et Silver** : le plan gratuit d'Atlas est limité à 512 Mo, et la base en occupait déjà 311. Copier les films de ces deux couches aurait dépassé la limite : leurs collections ont donc été renommées. Les petites collections ont été copiées.
- **Nettoyage** : le script a ajouté le champ `type`, remplacé les valeurs `NaN` par `null` et supprimé 5 films sans titre.

> ⚠️ **Ne plus jamais relancer cette migration.** Elle est terminée et les anciennes collections sont supprimées. Le script compare la base aux nombres de films de la sauvegarde, qui ne correspondent plus aux données actuelles. Pour mettre les données à jour, on utilise le pipeline (section 10).

---

## 7. Pipeline Bronze → Silver → Gold

### Collecte (`bronze.py`)
Le script parcourt `GET /discover/movie` pour chaque année de sortie de 1990 à 2025 (500 pages au maximum par année) et enregistre chaque film dans `bronze`, en upsert. Si TMDB reçoit trop de requêtes (429), le script attend 10 secondes et réessaie ; après trois refus de suite, ou pour toute autre erreur, la collecte s'arrête et l'exécution échoue.

En **mode rapide**, il lit seulement les 5 premières pages de l'année en cours, soit 100 films au maximum.

### Bronze → Silver (`silver.py`)

| Problème dans les données brutes | Traitement |
|---|---|
| Film en double | Un seul film gardé par ID, puis upsert : aucun doublon |
| Titre absent, vide ou fait d'espaces | Film exclu |
| Espaces autour du titre | Retirés |
| Date de sortie vide ou invalide | `releaseDate`, `year` et `decade` à `null` |
| Genres sous forme d'ID | Remplacés par leur nom en français |
| Autre valeur manquante (affiche, langue…) | `null`, jamais `NaN` |
| Film ajouté ou modifié par un admin (`isManual`) | Jamais modifié |

Les films sont écrits par lots de 1000. En mode rapide, seuls les films de l'exécution en cours (même `runId`) sont traités. Si aucun film n'est trouvé, le script échoue.

`pandas` est limité aux versions 2.x dans `src/pipeline/requirements.txt`, car pandas 3 traite autrement les textes manquants.

### Silver → Gold (`gold.py`)
Le script calcule les statistiques avec pandas et NumPy (comptages, moyennes, médianes, corrélations) et les écrit dans la collection `gold`. Il relit toujours tous les films, même en mode rapide. Sans filtre, l'API renvoie ces résultats déjà calculés ; avec certains filtres, elle refait le calcul à partir de `silver` (voir la section 11).

### Exécution
`pipeline/run.py` lance les trois scripts dans l'ordre et s'arrête au premier échec. Il a besoin de `MONGODB_URI` et de `TMDB_API_KEY`. Pour vérifier seulement les fichiers et les paquets Python, sans rien exécuter :

```bash
python pipeline/run.py --check
```

NestJS lance ce script (`PIPELINE_SCRIPT`) au moyen de `child_process` (`PythonExecutionService`). Il récupère le code de sortie et les messages de Python ; `PipelineService` enregistre les dates, la durée et le statut dans `pipeline_runs`.

En cas d'échec, le statut passe à `failed` et un message court est journalisé, sans arrêter l'API.

---

## 8. Questions d'analyse

| Question | Données utilisées | Résultat dans `gold` | Route |
|---|---|---|---|
| **Q1** — Quels genres sont les plus représentés ? | `genres` | `genre` | `GET /stats/genres?sortBy=movieCount` |
| **Q2** — Quelles langues ont le plus de films bien notés ? | `language`, `voteAverage`, `voteCount` | `language` | `GET /stats/languages` |
| **Q3** — Quels genres ont les meilleures notes moyennes ? | `genres`, `voteAverage`, `voteCount` | `genre` | `GET /stats/genres` |
| **Q4** — La popularité d'un film est-elle liée à sa note ? | `popularity`, `voteAverage`, `voteCount` | `popularity_rating` | `GET /stats/popularity-rating` |

Les méthodes, les résultats et les limites sont dans [`docs/analyses-biais-limites.md`](docs/analyses-biais-limites.md).

---

## 9. Recommandations (apprentissage machine)

> **Non réalisé.** Aucun modèle, aucun script (`recommend.py`, `evaluate.py`) et aucune route de recommandations n'existent dans la version remise. Le champ `recommendations` du schéma `silver` reste vide. Le tableau ci-dessous décrit seulement ce qui était prévu.

| Étape prévue | Détail |
|---|---|
| Objectif | Pour chaque film, trouver les 10 films les plus semblables (« Tu aimeras aussi ») |
| Modèle | Recommandation par contenu : texte = genres + mots-clés + réalisateur + acteurs → **TF-IDF** → **similarité cosinus** (scikit-learn) |
| Périmètre | Films avec au moins 50 votes |
| Validation | Sur 200 films populaires : précision@10 en comparant avec `/movie/{id}/recommendations` de TMDB, et comparaison avec un modèle de base (même genre seulement) |
| Interprétation | Explication des recommandations (genres et mots-clés en commun) et limites (films avec peu de mots-clés) |
| Utilisation | Résultat écrit dans le champ `recommendations` des films de `silver`, servi par `GET /movies/:id/recommendations` et affiché sur la fiche du film |

---

## 10. Déclenchement automatique

Le pipeline Python peut être lancé de deux façons. Dans les deux cas, NestJS crée un document dans `pipeline_runs`, lance le script avec `child_process` (`PythonExecutionService`), lit son code de sortie et enregistre le résultat.

| Mode | Déclencheur (`trigger`) | Comment |
|---|---|---|
| Automatique | `scheduled` | Tâche périodique `@nestjs/schedule` (`PipelineScheduler`), active seulement si `PIPELINE_CRON_ENABLED=true` |
| Manuel | `manual` | `POST /api/v1/admin/pipeline/run` (complet) ou `POST /api/v1/admin/pipeline/run/quick` (rapide), réservés au rôle `admin` |

Le champ `type` de l'exécution indique ce qui est collecté :

| `type` | Films collectés | Lancement |
|---|---|---|
| `full` | Années 1990 à 2025, 500 pages au maximum par année | Automatique ou manuel |
| `quick` | 5 premières pages de l'année en cours | Manuel seulement |

NestJS transmet le mode et l'identifiant de l'exécution à Python par les variables `PIPELINE_MODE` et `PIPELINE_RUN_ID`. Elles sont remplies automatiquement : il ne faut pas les mettre dans `.env`.

### Fréquence de la tâche automatique

| Élément | Valeur |
|---|---|
| Expression cron | `0 0 3 * * *` (secondes, minutes, heures, jour du mois, mois, jour de la semaine) |
| Fuseau horaire | `America/Toronto` |
| En clair | Tous les jours à 3 h du matin, heure de Montréal (heure normale ou heure d'été selon la saison) |
| Activation | `PIPELINE_CRON_ENABLED=true` ; la valeur par défaut est `false`, donc la tâche ne fait rien tant qu'on ne l'active pas |

L'expression et le fuseau sont écrits dans `src/pipeline/pipeline.scheduler.ts` : ils ne se changent pas par une variable d'environnement.

### Lancer une exécution à la main

Il faut le jeton d'un compte `admin` (obtenu avec `POST /auth/tokens`) :

```http
POST /api/v1/admin/pipeline/run
Authorization: Bearer <jeton admin>
```

Pour le mode rapide, utiliser `POST /api/v1/admin/pipeline/run/quick`.

La route n'attend pas la fin du traitement. Elle répond tout de suite `202 Accepted` avec l'exécution créée, puis le script tourne en arrière-plan :

```json
{
  "id": "6741a3e4c1d2e3f4a5061930",
  "type": "full",
  "trigger": "manual",
  "status": "running",
  "startedAt": "2026-12-04T20:30:00.000Z"
}
```

L'avancement se suit avec `GET /api/v1/admin/pipeline/runs/{id}`. Sans jeton : `401` ; avec un compte `user` : `403`.

### Une seule exécution à la fois

- Le verrou est pris avant tout accès à la base, donc deux demandes simultanées ne peuvent pas passer toutes les deux. Il est toujours libéré à la fin, que l'exécution réussisse, échoue, dépasse le temps maximal ou rencontre une erreur inattendue.
- **Lancement manuel pendant une exécution** : `409 Conflict` en Problem Details (« Une exécution du pipeline est déjà en cours. »), et aucun document n'est créé dans `pipeline_runs`.
- **Tâche automatique pendant une exécution** : elle saute ce tour sans erreur et écrit un avertissement (`warn`) dans les journaux du serveur. Elle réessaiera la nuit suivante.
- **Redémarrage du serveur** : au démarrage, les exécutions restées `running` (serveur arrêté pendant un traitement) passent à `failed` avec le message « Interrompue par un redémarrage du serveur. ».
- **Limite connue** : le verrou est gardé en mémoire. Il ne protège qu'une seule instance de l'API ; avec plusieurs instances, chacune pourrait lancer sa propre exécution.

### En cas d'échec

Un code de sortie différent de 0, un dépassement de `PIPELINE_TIMEOUT_MS` (le processus est alors arrêté) ou une erreur inattendue donnent le statut `failed`. Le serveur ne s'arrête pas :

- `errorMessages` contient seulement un message court en français, par exemple « Le script Python s'est terminé avec le code 1. », « Le pipeline a dépassé le temps maximal et a été arrêté. » ou « Le script Python n'a pas pu être lancé. ». La sortie d'erreur de Python (pile d'appels, chemins de fichiers) n'est jamais enregistrée en base ni renvoyée au client ;
- le détail complet (code de sortie et sortie d'erreur de Python) est écrit dans les journaux du serveur avec le `Logger` de NestJS ;
- la tâche automatique réessaiera la nuit suivante, à 3 h ; un admin peut aussi relancer à la main.

### Suivi des exécutions dans `pipeline_runs`

| Champ | Contenu |
|---|---|
| `type` | Mode d'exécution : `full` (complet) ou `quick` (rapide) |
| `trigger` | `scheduled` (tâche automatique) ou `manual` (route admin) |
| `status` | `running` au démarrage, puis `succeeded` ou `failed` |
| `startedAt`, `endedAt` | Dates de début et de fin (ISO 8601, UTC) |
| `durationMs` | Durée en millisecondes, calculée par NestJS |
| `exitCode` | Code de sortie du processus Python (`0` = fin normale, `null` si le processus a été arrêté) |
| `counts` | Volumes `fetched`, `inserted`, `updated`, `rejected` envoyés par Python, ou `null` |
| `errorMessages` | Message court en français en cas d'échec, sinon liste vide |

Les anciennes valeurs `trigger: "cron"` et `status: "success"` ne sont plus utilisées : elles sont remplacées par `scheduled` et `succeeded`. Les documents déjà enregistrés avec ces anciennes valeurs ne sont pas modifiés automatiquement.

### Transmission des volumes depuis Python

Le script Python doit écrire sur sa sortie standard une ligne qui commence exactement par `PIPELINE_COUNTS=`, suivie d'un objet JSON :

```text
PIPELINE_COUNTS={"fetched":150,"inserted":100,"updated":40,"rejected":10}
```

**Ces nombres illustrent seulement le format attendu**, ils ne représentent pas une collecte réelle. NestJS vérifie que les quatre valeurs sont des entiers positifs ou nuls ; si la ligne est absente ou incorrecte, `counts` vaut `null` et aucun volume n'est inventé.

### Configuration et état actuel

| Variable | Défaut | Rôle |
|---|---|---|
| `PYTHON_BIN` | `python3` | Interpréteur Python (sous Windows, utiliser `python` : `python3` y lance l'alias du Microsoft Store) |
| `PIPELINE_SCRIPT` | `pipeline/run.py` | Script lancé, chemin relatif au dossier de l'API |
| `PIPELINE_TIMEOUT_MS` | `7200000` (2 h) | Temps maximal avant l'arrêt du processus (minimum 1000) |
| `PIPELINE_CRON_ENABLED` | `false` | `true` pour activer la tâche automatique |
| `TMDB_API_KEY` | aucune | Clé TMDB transmise au script Python |

**État actuel** : `pipeline/run.py` enchaîne `bronze.py`, `silver.py` et `gold.py` (dans `src/pipeline/`). `bronze.py` écrit la ligne `PIPELINE_COUNTS=` à la fin de la collecte : les volumes portent donc sur `bronze`, et `rejected` vaut toujours 0. NestJS ne garde que les 10 000 derniers caractères affichés par Python ; si les scripts suivants écrivent beaucoup, la ligne peut être perdue et `counts` vaut alors `null`. La collecte complète est longue : `bronze.py` fait une pause de 0,3 seconde entre les pages. Il faut vérifier que `PIPELINE_TIMEOUT_MS` suffit avant d'activer la tâche automatique.

---

## 11. API REST

- **Base** : `/api/v1`
- **Documentation interactive** : `/docs` (Swagger UI), document OpenAPI en JSON sur `/docs/openapi.json`
- **Document OpenAPI exporté** : `docs/remise/openapi.json` (`npm run docs:openapi`, sans connexion à MongoDB)
- **Collection Postman** : `test/postman/regression.postman_collection.json` (section 15)

| Méthode | Route | Accès | Description |
|---|---|---|---|
| POST | `/users` | public | Créer un compte (rôle `user` imposé) |
| POST | `/auth/tokens` | public | Se connecter : obtenir un jeton JWT |
| GET | `/users/me` | user | Profil de l'utilisateur connecté |
| GET | `/movies` | public | Catalogue paginé, filtré et trié, avec recherche (q) |
| GET | `/movies/:tmdbId` | public | Détail d'un film |
| POST | `/movies` | admin | Ajouter un film |
| PATCH | `/movies/:tmdbId` | admin | Modifier un film |
| DELETE | `/movies/:tmdbId` | admin | Supprimer un film |
| GET | `/stats/kpis` | public | Indicateurs du tableau de bord (total de films, genre en tête, langue la mieux notée) |
| GET | `/stats/genres` | public | Genres les plus représentés ou les mieux notés (Q1, Q3) |
| GET | `/stats/languages` | public | Langues avec le plus de films bien notés (Q2) |
| GET | `/stats/popularity-rating` | public | Corrélation popularité/note + échantillon pour le nuage de points (Q4) |
| POST | `/admin/pipeline/run` | admin | Lancer collecte + traitement en arrière-plan (`202`, ou `409` si une exécution est déjà en cours) |
| POST | `/admin/pipeline/run/quick` | admin | Lancer une collecte rapide + traitement (mêmes réponses) |
| GET | `/admin/pipeline/runs` | admin | Historique des exécutions |
| GET | `/admin/pipeline/runs/:id` | admin | Détail d'une exécution |
| GET | `/admin/stats` | admin | Indicateurs de fonctionnement |

> Routes prévues mais **non réalisées** : `/movies/:tmdbId/recommendations`, `/lists/now-playing`, `/lists/upcoming`, `/lists/trending` et `/me/watchlist`.
> Les routes admin (`/admin/*` et `POST`, `PATCH`, `DELETE /movies`) sont réservées au rôle `admin` (`@Roles('admin')`) : sans jeton `401`, avec le rôle `user` `403`.

### Authentification dans Swagger
Les routes protégées affichent un cadenas dans `/docs`. Pour les appeler : envoyer `POST /auth/tokens` avec le courriel et le mot de passe, copier la valeur de `accessToken` dans la réponse, cliquer sur le bouton **Authorize** et coller le jeton tel quel, sans écrire `Bearer`. Le jeton reste enregistré dans le navigateur après un rafraîchissement de la page, jusqu'à ce qu'on clique sur **Logout**.

### Paramètres de `GET /movies`
`page` (défaut 1), `limit` (défaut 20, max 100), `q` (recherche dans le titre), `genre`, `language` (code ISO 639-1), `year`, `minRating` (0 à 10), `minVotes`, `sort` (`popularity`, `voteAverage`, `voteCount`, `releaseDate`, préfixe `-` pour décroissant ; défaut `-popularity`).

### Paramètres de `/stats`
Les quatre routes acceptent les mêmes filtres facultatifs :

| Filtre | Effet |
|---|---|
| `genre` | Garde les films de ce genre |
| `language` | Garde les films de cette langue originale (code ISO 639-1) |
| `minMovies` | Garde les langues qui ont au moins ce nombre de films dans le catalogue (défaut 0) |

Deux routes ont aussi un tri :
- `GET /stats/genres` : `sortBy` = `averageRating` (défaut) ou `movieCount`, en ordre décroissant.
- `GET /stats/languages` : `sortBy` = `wellRatedCount` (défaut), `percentage` ou `movieCount` ; `limit` (défaut 10, max 200). Un film « bien noté » a une note ≥ 7 et au moins 50 votes.

Selon les filtres, le résultat vient de `gold` ou il est recalculé à partir de `silver` :

| Route | Recalculé avec | Ce qui change |
|---|---|---|
| `/stats/kpis` | `genre`, `language` ou `minMovies` | Seuls `totalMovies`, `ratedMovies` et `averageRating` suivent les filtres ; les autres indicateurs restent ceux de tout le catalogue |
| `/stats/genres` | `genre`, `language` ou `minMovies` | Champs `movieCount`, `averageRating`, `ratedMovieCount` et `minVotes` seulement ; `sortBy` est ignoré, le tri se fait par `movieCount` |
| `/stats/languages` | `genre` ou `language` | Mêmes champs |
| `/stats/popularity-rating` | `language` ou `minMovies` | `pearson` et `spearman` valent `null` ; l'échantillon (2 000 films au maximum) est tiré au hasard à chaque appel |

### Exemple
Toutes les listes paginées (`/movies`, `/admin/pipeline/runs`) renvoient `{ data, meta: { page, limit, total, totalPages } }`.
```http
GET /api/v1/movies?genre=Action&minRating=7&sort=-voteAverage&page=1&limit=20
```
```json
{
  "data": [ { "tmdbId": 1726, "title": "Iron Man", "year": 2008, "voteAverage": 7.669 } ],
  "meta": { "page": 1, "limit": 20, "total": 1, "totalPages": 1, "updatedAt": "2026-12-01T19:00:00.000Z" }
}
```

### Codes de statut
| Code | Signification |
|---|---|
| 200 / 201 / 204 | Succès / créé / supprimé |
| 400 | Données invalides |
| 401 | Jeton manquant ou invalide |
| 403 | Rôle insuffisant |
| 404 | Ressource introuvable |
| 409 | Conflit (ex. email déjà utilisé) |
| 429 | Trop de requêtes |
| 500 | Erreur serveur (message générique, détail dans les logs) |

Format d'erreur : Problem Details (`Content-Type: application/problem+json`). Le champ `errors` n'apparaît que pour les erreurs de validation.
```json
{
  "type": "about:blank",
  "title": "Requête invalide",
  "status": 400,
  "detail": "Les données envoyées sont invalides.",
  "instance": "/api/v1/movies",
  "errors": ["Le paramètre minRating doit être un nombre."]
}
```

---

## 12. Sécurité

- **Sécurité par défaut** : un guard JWT global exige un jeton valide sur toutes les routes, sauf celles marquées `@Public()` (`GET /health`, `POST /users`, `POST /auth/tokens`, `GET /movies`, `GET /movies/:tmdbId` et les routes `/stats`). Une route oubliée est donc protégée (401 sans jeton valide).
- **Deux rôles** (`user`, `admin`) vérifiés côté serveur par un guard de rôles global, d'après le rôle relu en base à chaque requête (jamais une valeur envoyée par le client) : un compte supprimé est refusé (401) et un changement de rôle s'applique tout de suite, sans attendre l'expiration du jeton. Une route sans `@Roles` accepte tout utilisateur connecté ; `@Roles('admin')` refuse un `user` avec un 403.
- **Mots de passe** hachés avec bcrypt, limités à 72 octets (au-delà, bcrypt ignorerait la fin du mot de passe).
- **Validation des entrées** : `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`) et DTO `class-validator`.
- **Injection NoSQL** : refus des opérateurs MongoDB (`$gt`, `$ne`…) dans les paramètres.
- **Limitation de débit** : `@nestjs/throttler`, appliquée avant le guard JWT. Limite globale de 100 requêtes par minute, par adresse IP et par route (modifiable avec la variable `THROTTLE_LIMIT`) ; `POST /auth/tokens` : 5 par minute ; `POST /users` : 5 par minute ; `GET /health` n'est pas limitée. Au-delà, l'API répond 429 en Problem Details (« Trop de requêtes. Réessayez plus tard. ») avec l'en-tête `Retry-After`. Les valeurs sont des constantes dans `src/config/security.config.ts`. `trust proxy` vaut `TRUST_PROXY_HOPS` : avec `1`, l'adresse IP réelle est lue dans `X-Forwarded-For` (hébergement derrière un proxy) ; avec `0` (par défaut), cet en-tête est ignoré, pour qu'un client ne puisse pas changer d'adresse IP en le falsifiant.
- **En-têtes de sécurité** : `helmet` avec ses réglages par défaut (retire `X-Powered-By`, ajoute `X-Content-Type-Options`, `Strict-Transport-Security`, `Content-Security-Policy`, etc.). Swagger UI (`/docs`) fonctionne avec ces réglages.
- **CORS** : liste blanche stricte définie par `CLIENT_URL` (une ou plusieurs origines séparées par des virgules, correspondance exacte, jamais de `*`). Méthodes `GET`, `POST`, `PATCH`, `DELETE` et `OPTIONS` ; en-têtes autorisés `Authorization` et `Content-Type` ; `credentials` désactivé (le jeton passe par l'en-tête, pas par un cookie) ; en-têtes exposés `Location` et `Retry-After`. Une origine absente de la liste ne reçoit aucun `Access-Control-Allow-Origin`.
- **MongoDB Atlas** : utilisateur dédié aux droits limités, liste d'adresses IP autorisées.
- **HTTPS** obligatoire en production.
- **Secrets** (jeton TMDB, `JWT_SECRET`, URI MongoDB) uniquement dans les variables d'environnement, jamais dans Git ni dans le client.
- **Journalisation** des requêtes, des opérations et des échecs, sans mot de passe, jeton ni secret (voir ci-dessous).

### Journaux

Les journaux sont écrits par le `Logger` de NestJS sur la **sortie standard de la console** du serveur (terminal en développement, journal du conteneur ou de l'hébergeur en production). Aucun fichier de journal n'est créé par l'application, et les fichiers `*.log` ou le dossier `logs/` sont ignorés par Git. Sur Render, ils sont visibles dans l'onglet **Logs** du service. Un vrai extrait est fourni dans `docs/remise/exemple-journal.log` : l'API compilée y a été démarrée avec la base en mémoire des tests à la place de MongoDB (démarrage, puis une ligne par requête, dont une erreur 401 et deux erreurs 404).

Format d'une ligne :

```text
[Nest] <pid>  - <date et heure locales>     <NIVEAU> [<contexte>] <message>
```

| Contexte | Contenu |
|---|---|
| `NestFactory`, `InstanceLoader`, `RoutesResolver`, `RouterExplorer`, `NestApplication` | Démarrage : modules chargés, routes enregistrées, serveur prêt |
| `HTTP` | Une ligne par requête : méthode, chemin, code HTTP, durée en millisecondes (`src/common/middleware/request-logger.middleware.ts`). Niveau `LOG` pour 1xx à 3xx, `WARN` pour 4xx, `ERROR` pour 5xx |
| `ProblemDetailsFilter` | Erreurs inattendues (500), avec la pile d'appels |
| `PipelineService`, `PythonExecutionService`, `PipelineScheduler` | Début, fin et échec du pipeline, exécution déjà en cours (409) |

Les en-têtes (dont `Authorization`), le corps des requêtes, l'URI MongoDB et les secrets ne sont jamais journalisés.

---

## 13. Application cliente

> Le client est déployé sur https://bookmymovie-5zjq.onrender.com (section 16), mais **son code n'est pas dans ce dépôt** (pas de dossier `client/`). En local, l'API accepte un client React + Vite sur `http://localhost:5173` (origine CORS par défaut). Le tableau ci-dessous décrit les pages prévues ; « à l'affiche », « Tu aimeras aussi » et « Ma liste » n'ont pas de route dans l'API.

| Page prévue | Contenu |
|---|---|
| Accueil | À l'affiche au Canada, tendances du jour, bientôt en salle |
| Catalogue | Filtres, tri, tableau paginé, date de mise à jour |
| Fiche film | Détails, affiche, distribution, « Tu aimeras aussi », bouton « Ajouter à ma liste » |
| Ma liste | Films gardés par l'utilisateur |
| Statistiques | Indicateurs : nombre de films, genre le plus représenté, langue la mieux notée<br>Graphiques : genres les plus représentés ou les mieux notés, langues les mieux notées, popularité et note |
| Admin | Bouton « Lancer », statut du dernier run<br>Indicateurs : dernière exécution, films dans Bronze, taux d'échec<br>Graphiques : films mis à jour par jour, durée du pipeline, erreurs par exécution<br>Gestion des films |

---

## 14. Installation et configuration

### Prérequis
- Node.js 24 (version utilisée par le `Dockerfile` et la CI)
- Python 3.11+
- Un cluster MongoDB Atlas (ou MongoDB local)
- Un jeton d'API TMDB

### Variables d'environnement (`.env.example`)

Utilisées aujourd'hui et présentes dans `.env.example` (validées au démarrage avec Joi) :
```env
NODE_ENV=development
PORT=3000
MONGODB_URI=
JWT_SECRET=
JWT_EXPIRES_IN=1h
CLIENT_URL=http://localhost:5173
TRUST_PROXY_HOPS=0
PYTHON_BIN=python3
PIPELINE_SCRIPT=pipeline/run.py
PIPELINE_TIMEOUT_MS=7200000
PIPELINE_CRON_ENABLED=false
TMDB_API_KEY=
THROTTLE_LIMIT=100
```
`MONGODB_URI` est obligatoire ; `PORT` vaut `3000` par défaut et `NODE_ENV` vaut `development` par défaut (`development`, `production` ou `test`). `JWT_SECRET` est obligatoire (32 caractères minimum) ; `JWT_EXPIRES_IN` vaut `1h` par défaut (un nombre suivi de `s`, `m`, `h` ou `d`, par exemple `30m`). `CLIENT_URL` contient l'origine du client autorisée par CORS, ou plusieurs origines séparées par des virgules (par exemple `https://app.exemple.com,http://localhost:5173`), sans chemin ni barre oblique finale ; elle vaut `http://localhost:5173` par défaut et elle est obligatoire quand `NODE_ENV` vaut `production`. `TRUST_PROXY_HOPS` est le nombre de proxys de confiance devant l'API (entier ≥ 0) : `0` par défaut, obligatoire quand `NODE_ENV` vaut `production` (`1` derrière le proxy de l'hébergeur, `0` si l'API est exposée directement).

**Adresse MongoDB** : `MONGODB_URI` accepte les formes `mongodb+srv://` et `mongodb://`. Si le réseau bloque la forme `+srv` (erreur `querySrv`), utiliser l'adresse `mongodb://` avec la liste des serveurs, donnée par Atlas :
```env
MONGODB_URI=mongodb://<utilisateur>:<mot_de_passe>@<serveur1>:27017,<serveur2>:27017,<serveur3>:27017/bookmymovie?ssl=true&replicaSet=<nom>&authSource=admin
```
La base doit s'appeler `bookmymovie`, car les scripts Python utilisent ce nom.

Les variables du pipeline (voir la section 10) sont aussi présentes dans `.env.example` et validées par Joi : `PYTHON_BIN` vaut `python3` par défaut ; sous Windows, mettre `PYTHON_BIN=python`, car `python3` y lance l'alias du Microsoft Store (le test `src/pipeline/python-execution.service.spec.ts` utilise `PYTHON_BIN` s'il existe, sinon `python` sous Windows et `python3` ailleurs) ; `PIPELINE_SCRIPT` vaut `pipeline/run.py` par défaut (chemin relatif au dossier de l'API) ; `PIPELINE_TIMEOUT_MS` vaut `7200000` (2 h) par défaut, entier ≥ 1000 ; `PIPELINE_CRON_ENABLED` vaut `false` par défaut et n'accepte que `true` ou `false` ; `TMDB_API_KEY` est facultative pour démarrer l'API, mais obligatoire pour lancer le pipeline. La fréquence du cron est fixée dans le code : `CRON_SCHEDULE` n'est pas une variable utilisée, et l'interpréteur se configure avec `PYTHON_BIN` plutôt que `PYTHON_PATH`. Le lancement manuel est protégé par un jeton JWT admin : il n'y a plus de clé `ADMIN_PIPELINE_KEY`.

`THROTTLE_LIMIT` (facultative, `100` par défaut) change la limite globale de requêtes par minute et par adresse IP.

### Installation
```bash
# API
npm install

# Pipeline Python
python -m pip install -r src/pipeline/requirements.txt
```

### Lancement en développement
```bash
# API (http://localhost:3000, Swagger sur /docs)
npm run start:dev

# Vérification du pipeline Python (sans rien exécuter)
python pipeline/run.py --check
```

### Environnements
| Environnement | Fichier | Base |
|---|---|---|
| Développement | `.env` (copie de `.env.example`) | MongoDB Atlas ou MongoDB local |
| Tests Jest (unitaires et e2e) | aucun | Aucune base : les tests utilisent des modèles en mémoire |
| Tests Newman | `.env.test` (copie de `.env.test.example`) | MongoDB local `127.0.0.1:27018` seulement (Atlas refusé par `test/test-config.ts`), vidée par `npm run seed:test` |
| Production | Variables de l'hébergeur | Base de production |

---

## 15. Tests

| Type | Outil | Commande ou fichier |
|---|---|---|
| Unitaires | Jest | `npm run test` (`src/**/*.spec.ts`) |
| e2e (fonctionnels, sécurité, pipeline, migration) | Jest + Supertest | `npm run test:e2e` (`test/**/*.e2e-spec.ts`, sans MongoDB) |
| Couverture (≥ 70 % du code serveur) | Jest / Istanbul | `npm run test:cov:all` (tests unitaires + e2e) → `coverage/` |
| Charge | k6 | `k6 run test/load/test-charge.js` |
| Régression des routes | Postman / Newman | `test/postman/regression.postman_collection.json`, `npm run test:regression` (voir `docs/tests-regression-newman.md`) |
| Intégration continue | GitHub Actions | `.github/workflows/backend-ci.yml` (lint, tests, build) et `.github/workflows/newman-regression.yml` (Newman) |

**Couverture du code serveur** (`npm run test:cov:all`, 143 tests, 15 décembre 2026) : 86,78 % des lignes, 72,94 % des branches, 80,35 % des fonctions et 86,88 % des instructions. Le code mesuré exclut `main.ts`, les modules, les schémas, les DTO et l'ancien dossier `src/modules/`. Le rapport est copié dans `docs/remise/couverture/`.

**Tests de charge** : les résultats et leur résumé sont dans `docs/remise/tests-charge/`. Aucune erreur sur 7 969 requêtes avec 50 utilisateurs, mais le seuil « 95 % des réponses en moins de 500 ms » n'est pas atteint (p95 de 959 ms).

Scénarios de sécurité testés : route admin sans jeton (401), avec un jeton user (403), entrée invalide (400), trop de requêtes (429). L'injection NoSQL (opérateurs `$gt`, `$ne`… dans les paramètres) n'a pas de test dédié.

Les tests de sécurité (`test/security/`) n'ont besoin ni de MongoDB ni du fichier `.env` : `npm run test:e2e -- security`.

---

## 16. Déploiement

| Élément | Adresse |
|---|---|
| API | https://bookmymovie-api.onrender.com (base des routes : `/api/v1`) |
| Documentation Swagger | https://bookmymovie-api.onrender.com/docs |
| Client | https://bookmymovie-5zjq.onrender.com |

Les deux services sont hébergés sur **Render**, en HTTPS (certificat fourni par Render). La base de données est sur **MongoDB Atlas**. Le code du client n'est pas dans ce dépôt.

### API (Render, Web Service Docker)

| Réglage | Valeur |
|---|---|
| Type de service | Web Service, environnement **Docker** (image construite avec le `Dockerfile` du dépôt : Node 24, Python 3, `npm run start:prod`) |
| Branche déployée | `develop` |
| Health Check Path | `/api/v1/health` |
| `NODE_ENV` | `production` |
| `TRUST_PROXY_HOPS` | `1` (l'API est derrière le proxy de Render) |
| `CLIENT_URL` | Adresse du client : `https://bookmymovie-5zjq.onrender.com` |
| `PIPELINE_CRON_ENABLED` | `false` (pas de collecte automatique sur le plan gratuit) |
| `MONGODB_URI`, `JWT_SECRET`, `TMDB_API_KEY` | Secrets saisis seulement dans le tableau de bord de Render, jamais dans Git |

Les autres variables gardent leur valeur par défaut (voir la section 14). Avec `NODE_ENV=production`, Mongoose ne crée pas les index au démarrage : ils existent déjà dans Atlas.

### Client (Render, Static Site)

| Réglage | Valeur |
|---|---|
| Type de service | Static Site |
| Commande de build | `npm install && npm run build` |
| Dossier publié | `dist` |
| Variable | `VITE_API_URL` : adresse de l'API (`https://bookmymovie-api.onrender.com/api/v1`) |
| Règle de réécriture | `/*` vers `/index.html` (action **Rewrite**), pour que les routes du client fonctionnent quand on recharge une page |

### MongoDB Atlas

Render n'a pas d'adresse IP de sortie fixe sur le plan gratuit : la liste d'accès réseau d'Atlas autorise donc `0.0.0.0/0`. La base reste protégée par l'utilisateur dédié, son mot de passe et TLS.

### Mise en veille (plan gratuit)

Sur le plan gratuit de Render, l'API s'endort après environ 15 minutes sans requête. La **première requête** après la mise en veille prend **environ 50 secondes**, le temps que le service redémarre ; les suivantes sont rapides.

### Lancement en production (sans Render)
```bash
npm run build
npm run start:prod
```

### Avec Docker
```bash
docker build -t movieanalytics-api .
docker run --env-file .env -p 3000:3000 movieanalytics-api
```

### Intégration continue

GitHub Actions sur `develop`, `sprint-2` et `main` : lint, tests unitaires et e2e, build (`.github/workflows/backend-ci.yml`) ; Newman (`.github/workflows/newman-regression.yml`).

---

## 17. Limites et biais

- Données remplies par la communauté TMDB : erreurs et valeurs manquantes possibles.
- Beaucoup de films ont peu ou pas de votes : les analyses de notes portent sur un sous-ensemble.
- La collecte s'arrête à 500 pages par année, triées par popularité : les films peu connus sont moins présents.
- Surreprésentation des films américains populaires.
- Notes provenant seulement des utilisateurs de TMDB.
- Limite de 512 Mo du plan gratuit d'Atlas : il faut surveiller la taille des données et des index.

---

## 18. Feuille de route

État à la remise : `[x]` fait dans ce dépôt, `[ ]` non réalisé ou hors du dépôt.

### Sprint 1 — Base du projet et données
- [ ] Validation du sujet et de la définition d'une observation (hors du dépôt)
- [x] Dépôt et branches (GitHub Projects : hors du dépôt)
- [x] Jeton TMDB et tests d'appels
- [x] MongoDB Atlas, utilisateur limité, `.env.example`
- [x] Import initial des films dans Bronze
- [x] Squelette NestJS (`/api/v1`, Swagger)
- [ ] Squelette React (code hors de ce dépôt)

### Sprint 2 — Nettoyage et API
- [x] `silver.py` (Bronze → Silver)
- [x] `gold.py` (Silver → Gold)
- [ ] Notebook EDA (non réalisé)
- [x] Authentification JWT et rôles
- [x] CRUD des films (filtres, tris, pagination, recherche)
- [x] Routes `/stats`
- [ ] Routes `/lists` (non réalisé)
- [x] Index MongoDB

### Sprint 3 — Automatisation, recommandations et site
- [x] Cron de chaque nuit
- [x] Exécution du Python depuis NestJS + `pipeline_runs`
- [ ] `recommend.py` + route de recommandations (non réalisé)
- [x] Routes admin
- [ ] « Ma liste » (non réalisé)
- [ ] Pages utilisateur et graphiques (code hors de ce dépôt)
- [ ] Tableau admin (code hors de ce dépôt)
- [x] Sécurité (throttler, helmet, CORS, validation, injection NoSQL)
- [x] Tests Jest fonctionnels et de sécurité

### Sprint 4 — Validation, déploiement et remise
- [ ] `evaluate.py` (validation du modèle, non réalisé)
- [x] Dockerfile
- [x] Déploiement HTTPS sur Render (API et client)
- [x] GitHub Actions
- [x] Tests de charge k6 + rapport
- [x] Collection Postman et Swagger complets
- [ ] Rapport de projet, rapport d'analyse, présentation (hors du dépôt)
- [ ] Vidéo de démo client et vidéo technique (hors du dépôt)

---

## 19. Crédits et licence des données

Ce projet utilise l'API TMDB mais n'est ni approuvé ni certifié par TMDB.
Données fournies par [The Movie Database (TMDB)](https://www.themoviedb.org/), pour un usage non commercial.

Projet scolaire réalisé dans le cadre du cours 420-514 au Cégep Marie-Victorin.

---

## 20. Livrables de la remise

Tous les fichiers sont dans `docs/remise/`.

| Livrable | Fichier | Comment le régénérer |
|---|---|---|
| Rapport de couverture (résumé texte) | `docs/remise/couverture/resume-couverture.txt` | `npm run test:cov:all` |
| Rapport de couverture (HTML) | `docs/remise/couverture/lcov-report/index.html` | `npm run test:cov:all`, puis copier `coverage/lcov-report/` |
| Document OpenAPI (Swagger) | `docs/remise/openapi.json` | `npm run docs:openapi` |
| Exemple de journalisation | `docs/remise/exemple-journal.log` | Extrait de la console du serveur (section 12, « Journaux ») |
| Résultats des tests de charge | `docs/remise/tests-charge/resume-charge.json`, `docs/remise/tests-charge/rapport-charge.html` (50 utilisateurs) | `k6 run test/load/test-charge.js` |
| Résultats des tests de charge (10 utilisateurs) | `docs/remise/tests-charge/resume-charge-10vus.json`, `docs/remise/tests-charge/rapport-charge-10vus.html` | k6 |
| Résumé des tests de charge | `docs/remise/tests-charge/resume.md` | — |

Autres livrables dans le dépôt :

| Livrable | Fichier |
|---|---|
| Collection Postman et environnement | `test/postman/regression.postman_collection.json`, `test/postman/test.postman_environment.json` |
| Fichiers de configuration | `.env.example`, `.env.test.example`, `Dockerfile`, `.github/workflows/backend-ci.yml`, `.github/workflows/newman-regression.yml`, `jest.coverage.config.ts` |
| Documentation | `README.md`, `docs/contrat-api.md`, `docs/sources-donnees.md`, `docs/analyses-biais-limites.md`, `docs/tests-regression-newman.md` |

**API déployée** : https://bookmymovie-api.onrender.com (Swagger : https://bookmymovie-api.onrender.com/docs)
**Client déployé** : https://bookmymovie-5zjq.onrender.com
