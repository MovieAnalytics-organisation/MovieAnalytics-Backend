# BookMyMovie

> Projet final — 420-514 Collecte et interprétation des données (Automne 2026), Cégep Marie-Victorin
> Service de collecte, traitement et stockage de données avec une API RESTful

BookMyMovie aide les gens à **trouver le bon film**. Le site permet de trier et filtrer des milliers de films, de voir les films à l'affiche au Canada, de recevoir des recommandations calculées par notre propre modèle, de garder ses films dans « Ma liste » et de consulter des statistiques sur le cinéma.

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

---

## 1. Fonctionnalités

### Côté utilisateur
- **Catalogue** trié et filtré : genre, année, note, durée, langue, avec pagination côté serveur.
- **Recherche** par titre.
- **À l'affiche** au Canada, **bientôt en salle** et **tendances du jour**, mis à jour chaque nuit.
- **Fiche d'un film** : résumé, affiche, réalisateur, acteurs, classement au Canada.
- **« Tu aimeras aussi »** : 10 recommandations calculées par notre modèle.
- **Ma liste** : ajouter ou retirer des films (compte requis).
- **Statistiques** : 3 indicateurs et 3 graphiques issus des données Gold.

### Côté administrateur
- Lancement manuel de la collecte et du traitement, avec suivi de la réussite ou de l'échec.
- Historique des exécutions du pipeline.
- Gestion des films (ajouter, corriger, supprimer), puis relance du traitement.
- 3 indicateurs et 3 graphiques de fonctionnement.

---

## 2. Public cible

| Public | Utilisation |
|---|---|
| Cinéphiles et grand public | Chercher un film, voir ce qui est à l'affiche, recevoir des recommandations, garder sa liste |
| Personnes curieuses du marché du cinéma (étudiants, petits producteurs) | Consulter la rentabilité par genre et par budget, les tendances par décennie |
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
| Temps réel ? | Non : collecte **périodique** (chaque nuit) |
| Volume visé | **150 000 films** dans Bronze (seuil de l'énoncé : 100 000) |
| Observation | **1 observation = 1 film**, identifié par son ID TMDB (unique) |

### Routes TMDB utilisées

| Route | Usage |
|---|---|
| Daily ID exports (`files.tmdb.org`) | Liste de tous les ID de films pour l'import initial |
| `GET /movie/{id}?append_to_response=credits,keywords,release_dates` | Détail complet d'un film en un seul appel |
| `GET /movie/changes` | Films modifiés dans les dernières 24 h |
| `GET /movie/now_playing?region=CA` | Films à l'affiche au Canada |
| `GET /movie/upcoming?region=CA` | Films à venir au Canada |
| `GET /trending/movie/day` | Tendances du jour |
| `GET /genre/movie/list` | Liste des genres |
| `GET /movie/{id}/recommendations` | Uniquement pour **valider** notre modèle (pas affiché) |

### Unicité et doublons
- `_id` de `movies_bronze` = ID TMDB → insertion en **upsert**, un film n'est jamais compté deux fois.
- Les listes quotidiennes (à l'affiche, bientôt, tendances) ne comptent pas dans le seuil : elles référencent des films déjà présents.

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
                          (films nettoyés, statistiques, recommandations)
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
├── src/                          # Serveur NestJS + TypeScript
│   ├── main.ts                   # démarrage de l'application
│   ├── configure-app.ts          # préfixe /api, versionnement, validation, filtres
│   ├── configure-swagger.ts      # documentation OpenAPI
│   ├── app.module.ts             # configuration, connexion MongoDB, modules
│   ├── config/                   # configuration typée (database.config.ts)
│   ├── common/                   # filtre d'erreurs (intercepteurs et décorateurs à venir)
│   ├── health/                   # route d'état de l'API
│   ├── collect/                  # client TMDB, tâches cron, schémas Bronze
│   ├── movies/                   # films (Silver) : filtres, tris, recherche, recommandations
│   ├── lists/                    # à l'affiche, bientôt, tendances (Silver)
│   ├── stats/                    # lecture des collections Gold
│   ├── users/                    # comptes utilisateurs
│   ├── watchlist/                # « Ma liste »
│   ├── pipeline/                 # exécution du Python, suivi pipeline_runs
│   ├── auth/                     # connexion, JWT et guards (JWT global, rôles) ; l'inscription passe par users/
│   └── admin/                    # à venir : routes réservées à l'administrateur
├── test/                         # tests e2e (Jest + Supertest)
├── package.json
├── Dockerfile                    # image Node + Python
├── pipeline/                     # Traitement Python
│   ├── clean.py                  # Bronze → Silver
│   ├── gold.py                   # Silver → Gold
│   ├── recommend.py              # recommandations (TF-IDF + similarité cosinus)
│   ├── evaluate.py               # validation du modèle
│   ├── run.py                    # point d'entrée appelé par NestJS
│   └── requirements.txt
├── scripts/
│   └── import_initial.ts         # import initial des films dans Bronze
├── notebooks/
│   └── eda.ipynb                 # analyse exploratoire (EDA)
├── client/                       # Application React + Vite + Chart.js
│   ├── src/
│   │   ├── pages/                # Accueil, Catalogue, Film, Ma liste, Stats, Admin
│   │   ├── components/
│   │   ├── services/             # appels à l'API
│   │   └── main.tsx
│   └── package.json
├── tests/
│   └── load/                     # scripts de tests de charge k6
├── docs/
│   ├── postman/                  # collection Postman
│   ├── rapport-projet.md
│   └── rapport-analyse.md
├── .github/workflows/ci.yml      # CI/CD : tests avant chaque déploiement
├── .env.example
└── README.md
```

---

## 6. Modèle de données MongoDB

### Bronze

**`movies_bronze`** — un document par film, brut (compte pour le seuil des 100 000)
```json
{
  "_id": 123456,
  "raw": { "...": "réponse TMDB (détails + credits + keywords + release_dates)" },
  "fetchedAt": "2026-11-20T03:00:00Z",
  "runId": "6740f1..."
}
```

**`daily_lists_bronze`** — pages brutes des listes du jour (`now_playing`, `upcoming`, `trending`)
```json
{ "list": "now_playing", "date": "2026-11-20", "region": "CA", "page": 1, "raw": { "...": "réponse TMDB" } }
```

### Silver

**`movies_silver`** — film nettoyé
```json
{
  "_id": 123456,
  "title": "Un film",
  "releaseDate": "2019-05-10T00:00:00Z",
  "year": 2019,
  "decade": 2010,
  "runtime": 112,
  "genres": ["Drama", "Crime"],
  "keywords": ["heist", "betrayal"],
  "director": "Nom Réalisateur",
  "cast": ["Acteur 1", "Acteur 2", "Acteur 3", "Acteur 4", "Acteur 5"],
  "certificationCA": "13+",
  "language": "en",
  "budget": 20000000,
  "revenue": 85000000,
  "roi": 4.25,
  "voteAverage": 7.4,
  "voteCount": 3200,
  "popularity": 25.1,
  "posterPath": "/abc.jpg",
  "recommendations": [550, 680, 13],
  "isManual": false,
  "updatedAt": "2026-11-20T03:12:00Z"
}
```

**`daily_lists_silver`** — une ligne par film, par jour et par liste
```json
{ "movieId": 123456, "date": "2026-11-20", "list": "now_playing", "rank": 4 }
```

### Gold

| Collection | Contenu | Champs |
|---|---|---|
| `gold_kpis` | Nombre de films, note moyenne, genre le plus populaire, films à l'affiche, date de mise à jour | `totalMovies`, `averageRating`, `topGenre`, `nowPlayingCount`, `updatedAt` |
| `gold_genres` | Par genre : note moyenne, médiane, nombre de films, popularité | `genre`, `averageRating`, `medianRating`, `movieCount`, `averagePopularity` |
| `gold_roi` | Rentabilité médiane par genre et par tranche de budget | `genre`, `budgetBracket`, `movieCount`, `medianRoi` |
| `gold_decades` | Par décennie : nombre de films, durée moyenne, note moyenne | `decade`, `movieCount`, `averageRuntime`, `averageRating` |
| `gold_now_playing` | Films à l'affiche aujourd'hui + nombre de jours à l'affiche | `movieId`, `title`, `posterPath`, `daysInTheaters`, `rank` |
| `gold_trending` | Tendances du jour + films restés le plus longtemps en tendance | `movieId`, `title`, `posterPath`, `daysTrending`, `rankToday` |

### Gestion

| Collection | Contenu |
|---|---|
| `users` | `email`, `passwordHash` (bcrypt, jamais renvoyé), `role` (`user` / `admin`), `createdAt` |
| `watchlists` | `userId` (référence), `movieIds` (liste d'ID de films), `updatedAt` |
| `pipeline_runs` | `type`, `startedAt`, `endedAt`, `durationMs`, `exitCode`, `trigger` (`scheduled` / `manual`), `status` (`running` / `succeeded` / `failed`), `counts` (`fetched`, `inserted`, `updated`, `rejected`) ou `null`, `errorMessages` |

### Documents imbriqués ou références

| Donnée | Choix | Pourquoi |
|---|---|---|
| Genres, mots-clés, 5 acteurs, réalisateur, recommandations dans `movies_silver` | **Imbriqués** | Petites listes (quelques dizaines de valeurs au plus), toujours lues avec le film. On évite une jointure à chaque affichage de fiche, et un index multi-clé sur `genres` suffit pour filtrer. |
| `watchlists.userId` → `users` | **Référence** | Un utilisateur et sa liste évoluent séparément ; on ne veut pas relire ou réécrire le compte à chaque ajout de film. |
| `watchlists.movieIds` → `movies_silver` | **Références** (liste d'ID) | Un même film peut être dans des milliers de listes : le copier gonflerait la base et le rendrait vite périmé. |
| `daily_lists_silver.movieId` → `movies_silver` | **Référence** | La collection grossit chaque jour (un document par film, par jour et par liste) ; imbriquer l'historique dans le film ferait grossir chaque film sans limite. |
| `movies_bronze.runId` → `pipeline_runs` | **Référence** | Permet de retrouver ce qu'une exécution a collecté sans dupliquer ses statistiques. |

La connexion est configurée dans `src/app.module.ts` (`MongooseModule.forRootAsync`, URI lue depuis `MONGODB_URI` par `src/config/database.config.ts`). La configuration est validée avec Joi : l'application refuse de démarrer si `MONGODB_URI` est absente. Chaque schéma se trouve dans le dossier `schemas/` du module qui l'utilise (par exemple `src/movies/schemas/movie-silver.schema.ts`).

### Index

| Collection | Index |
|---|---|
| `movies_bronze` | `runId`, `fetchedAt` |
| `daily_lists_bronze` | Unique `{ list, date, region, page }` |
| `movies_silver` | `genres`, `year`, `language`, `voteAverage`, `runtime`, `popularity`, texte sur `title` |
| `daily_lists_silver` | Unique `{ movieId, date, list }`, `date` |
| `gold_genres` / `gold_decades` | Unique `genre` / unique `decade` |
| `gold_roi` | Unique `{ genre, budgetBracket }` |
| `gold_now_playing` / `gold_trending` | Unique `movieId` |
| `watchlists` | Unique `userId` |
| `users` | Unique `email` |
| `pipeline_runs` | `startedAt` |

---

## 7. Pipeline Bronze → Silver → Gold

### Bronze → Silver (`clean.py`)

| Problème dans les données brutes | Traitement |
|---|---|
| `budget`, `revenue` ou `runtime` à 0 | Remplacés par `null` (inconnu) |
| `release_date` vide | `null` ; `year` et `decade` calculés seulement si la date existe |
| Budgets aberrants (ex. 1 $ ou 100 $) | Conservés seulement au-dessus de 1 000 $ |
| Notes peu fiables (ex. 10/10 avec 1 vote) | Exclues des analyses de notes si `vote_count` < 50 |
| Films non sortis (`Rumored`, `Planned`) | Exclus des analyses, conservés en Bronze |
| Genres et mots-clés en objets `{id, name}` | Réduits à une liste de noms |
| Distribution complète (dizaines de personnes) | 5 premiers acteurs + réalisateur |
| Dates de sortie de tous les pays | Canada seulement (date + classement) |
| Durées aberrantes | Conservées entre 40 et 300 minutes |
| Films mis à jour plusieurs fois | Upsert par ID, aucun doublon |
| Film présent plusieurs jours dans une liste | Une ligne par `movieId + date + list` |

### Silver → Gold (`gold.py`)
Agrégations pandas et NumPy (moyennes, médianes, comptages, rentabilité, corrélations), écrites dans les collections `gold_*`. Le client ne reçoit que ces résultats agrégés.

### Exécution
NestJS lance le script défini par `PIPELINE_SCRIPT` au moyen de `child_process` (`PythonExecutionService`). Le service récupère le code de sortie et les messages de Python ; `PipelineService` enregistre les dates, la durée et le statut dans `pipeline_runs`.

Le futur script principal `pipeline/run.py` devra enchaîner les traitements Bronze → Silver → Gold et les recommandations. À ce stade, `pipeline/test_run.py` permet de vérifier l'orchestration **sans effectuer de collecte TMDB réelle**.

Pour transmettre les volumes réellement calculés, Python doit écrire une ligne `PIPELINE_COUNTS=` suivie d'un objet JSON, selon le format indiqué dans la section 10. Si cette ligne n'est pas disponible ou est invalide, `counts` vaut `null` ; aucun volume n'est inventé.

En cas d'échec, le statut passe à `failed` et un message court est journalisé, sans arrêter l'API.

---

## 8. Questions d'analyse

### Q1 — Quels genres ont les meilleures notes et la plus grande popularité ?
- **Données** : genres, `voteAverage`, `voteCount`, `popularity`.
- **Méthode** : `explode` des genres (pandas), films avec au moins 50 votes, moyenne et médiane par genre.
- **Résultat attendu** : classement des genres.
- **Décision** : aider l'utilisateur à choisir un genre ; alimente le graphique « Note par genre ».

### Q2 — Un gros budget rapporte-t-il plus, et dans quel genre ?
- **Données** : `budget`, `revenue`, genres (films avec les deux valeurs connues).
- **Méthode** : rentabilité = recettes ÷ budget (NumPy), médiane par genre et par tranche de budget (< 10 M$, 10–50 M$, > 50 M$).
- **Résultat attendu** : genres et tranches les plus rentables.
- **Décision** : montrer quels types de films sont les moins risqués.

### Q3 — Quels films restent le plus longtemps à l'affiche et dans les tendances ?
Calculé à partir des captures quotidiennes de `now_playing` et `trending`.

### Q4 — Comment le nombre de films, leur durée et leur note évoluent-ils par décennie ?

L'exploration détaillée est dans `notebooks/eda.ipynb`. Le service ne dépend pas du notebook.

---

## 9. Recommandations (apprentissage machine)

| Étape | Détail |
|---|---|
| Objectif | Pour chaque film, trouver les 10 films les plus semblables (« Tu aimeras aussi ») |
| Modèle | Recommandation par contenu : texte = genres + mots-clés + réalisateur + acteurs → **TF-IDF** → **similarité cosinus** (scikit-learn) |
| Périmètre | Films avec au moins 50 votes |
| Validation | Sur 200 films populaires : précision@10 en comparant avec `/movie/{id}/recommendations` de TMDB, et comparaison avec un modèle de base (même genre seulement) |
| Interprétation | Explication des recommandations (genres et mots-clés en commun) et limites (films avec peu de mots-clés) |
| Utilisation | Résultat écrit dans `movies_silver.recommendations`, servi par `GET /movies/:id/recommendations` et affiché sur la fiche du film |

---

## 10. Déclenchement automatique

Le pipeline Python peut être lancé de deux façons. Dans les deux cas, NestJS crée un document dans `pipeline_runs`, lance le script avec `child_process` (`PythonExecutionService`), lit son code de sortie et enregistre le résultat.

| Mode | Déclencheur (`trigger`) | Comment |
|---|---|---|
| Automatique | `scheduled` | Tâche périodique `@nestjs/schedule` (`PipelineScheduler`), active seulement si `PIPELINE_CRON_ENABLED=true` |
| Manuel | `manual` | `POST /api/v1/admin/pipeline/run`, réservé au rôle `admin` |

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
| `type` | Type de traitement : toujours `full` pour l'instant |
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

**État actuel** : le script par défaut `pipeline/run.py` n'existe pas encore dans le dépôt. Seul `src/pipeline/bronze.py` (collecte Bronze) est présent, et il n'écrit pas encore la ligne `PIPELINE_COUNTS=`. Tant que le script complet Bronze → Silver → Gold n'est pas prêt, une exécution se termine par `failed` (« Le script Python s'est terminé avec le code 2. », le code que renvoie Python quand le fichier est introuvable). Il ne faut donc pas activer la tâche automatique pour l'instant.

### Import initial (une seule fois)
```bash
npm run import:initial
```
Télécharge la liste des ID, sélectionne 150 000 films non adultes et enregistre leur détail dans `movies_bronze` (environ 2 h, avec reprise automatique sur erreur 429).

---

## 11. API REST

- **Base** : `/api/v1`
- **Documentation interactive** : `/docs` (Swagger UI), document OpenAPI en JSON sur `/docs/openapi.json`
- **Collection Postman** : `docs/postman/`

| Méthode | Route | Accès | Description |
|---|---|---|---|
| POST | `/users` | public | Créer un compte (rôle `user` imposé) |
| POST | `/auth/tokens` | public | Se connecter : obtenir un jeton JWT |
| GET | `/users/me` | user | Profil de l'utilisateur connecté |
| GET | `/movies` | public | Catalogue paginé, filtré et trié, avec recherche (q) |
| GET | `/movies/:tmdbId` | public | Détail d'un film |
| GET | `/movies/:tmdbId/recommendations` | user | Recommandations de notre modèle |
| POST | `/movies` | admin | Ajouter un film |
| PATCH | `/movies/:tmdbId` | admin | Modifier un film |
| DELETE | `/movies/:tmdbId` | admin | Supprimer un film |
| GET | `/lists/now-playing` | user | Films à l'affiche au Canada |
| GET | `/lists/upcoming` | user | Films à venir |
| GET | `/lists/trending` | user | Tendances du jour |
| GET | `/stats/kpis` | public | Indicateurs du tableau de bord (total de films, genre en tête, langue la mieux notée) |
| GET | `/stats/genres` | public | Genres les plus représentés ou les mieux notés (Q1, Q3) |
| GET | `/stats/languages` | public | Langues avec le plus de films bien notés (Q2) |
| GET | `/stats/popularity-rating` | public | Corrélation popularité/note + échantillon pour le nuage de points (Q4) |
| GET | `/me/watchlist` | user | Voir « Ma liste » |
| POST | `/me/watchlist/:movieId` | user | Ajouter un film |
| DELETE | `/me/watchlist/:movieId` | user | Retirer un film |
| POST | `/admin/pipeline/run` | admin | Lancer collecte + traitement en arrière-plan (`202`, ou `409` si une exécution est déjà en cours) |
| GET | `/admin/pipeline/runs` | admin | Historique des exécutions |
| GET | `/admin/pipeline/runs/:id` | admin | Détail d'une exécution |
| GET | `/admin/stats` | admin | Indicateurs de fonctionnement |

> Routes **à venir** (en cours de développement) : `/movies/:tmdbId/recommendations`, `/lists/*`, `/me/watchlist*`.
> Les routes admin (`/admin/*` et `POST`, `PATCH`, `DELETE /movies`) sont réservées au rôle `admin` (`@Roles('admin')`) : sans jeton `401`, avec le rôle `user` `403`. Les routes admin `POST`, `PATCH` et `DELETE /movies` seront réservées de la même façon ; le guard JWT global les protège déjà par défaut.

### Authentification dans Swagger
Les routes protégées affichent un cadenas dans `/docs`. Pour les appeler : envoyer `POST /auth/tokens` avec le courriel et le mot de passe, copier la valeur de `accessToken` dans la réponse, cliquer sur le bouton **Authorize** et coller le jeton tel quel, sans écrire `Bearer`. Le jeton reste enregistré dans le navigateur après un rafraîchissement de la page, jusqu'à ce qu'on clique sur **Logout**.

### Paramètres de `GET /movies`
`page` (défaut 1), `limit` (défaut 20, max 100), `q` (recherche dans le titre), `genre`, `language` (code ISO 639-1), `year`, `minRating` (0 à 10), `minVotes`, `sort` (`popularity`, `voteAverage`, `voteCount`, `releaseDate`, préfixe `-` pour décroissant ; défaut `-popularity`).

### Paramètres de `/stats`
- `GET /stats/genres` : `sortBy` = `averageRating` (défaut) ou `movieCount`, en ordre décroissant.
- `GET /stats/languages` : `sortBy` = `wellRatedCount` (défaut), `percentage` ou `movieCount` ; `limit` (défaut 10, max 200) ; `minMovies` (défaut 0). Un film « bien noté » a une note ≥ 7 et au moins 100 votes.
- `GET /stats/popularity-rating` : `genre` (facultatif). Sans genre, la corrélation porte sur tous les films notés.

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

- **Sécurité par défaut** : un guard JWT global exige un jeton valide sur toutes les routes, sauf celles marquées `@Public()` (`GET /health`, `POST /users`, `POST /auth/tokens`). Une route oubliée est donc protégée (401 sans jeton valide).
- **Deux rôles** (`user`, `admin`) vérifiés côté serveur par un guard de rôles global, d'après le rôle relu en base à chaque requête (jamais une valeur envoyée par le client) : un compte supprimé est refusé (401) et un changement de rôle s'applique tout de suite, sans attendre l'expiration du jeton. Une route sans `@Roles` accepte tout utilisateur connecté ; `@Roles('admin')` refuse un `user` avec un 403.
- **Mots de passe** hachés avec bcrypt, limités à 72 octets (au-delà, bcrypt ignorerait la fin du mot de passe).
- **Validation des entrées** : `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`) et DTO `class-validator`.
- **Injection NoSQL** : refus des opérateurs MongoDB (`$gt`, `$ne`…) dans les paramètres.
- **Limitation de débit** : `@nestjs/throttler`, appliquée avant le guard JWT. Limite globale de 100 requêtes par minute, par adresse IP et par route ; `POST /auth/tokens` : 5 par minute ; `POST /users` : 5 par heure ; `GET /health` n'est pas limitée. Au-delà, l'API répond 429 en Problem Details (« Trop de requêtes. Réessayez plus tard. ») avec l'en-tête `Retry-After`. Les valeurs sont des constantes dans `src/config/security.config.ts`. `trust proxy` vaut `TRUST_PROXY_HOPS` : avec `1`, l'adresse IP réelle est lue dans `X-Forwarded-For` (hébergement derrière un proxy) ; avec `0` (par défaut), cet en-tête est ignoré, pour qu'un client ne puisse pas changer d'adresse IP en le falsifiant.
- **En-têtes de sécurité** : `helmet` avec ses réglages par défaut (retire `X-Powered-By`, ajoute `X-Content-Type-Options`, `Strict-Transport-Security`, `Content-Security-Policy`, etc.). Swagger UI (`/docs`) fonctionne avec ces réglages.
- **CORS** : liste blanche stricte définie par `CLIENT_URL` (une ou plusieurs origines séparées par des virgules, correspondance exacte, jamais de `*`). Méthodes `GET`, `POST`, `PATCH`, `DELETE` et `OPTIONS` ; en-têtes autorisés `Authorization` et `Content-Type` ; `credentials` désactivé (le jeton passe par l'en-tête, pas par un cookie) ; en-têtes exposés `Location` et `Retry-After`. Une origine absente de la liste ne reçoit aucun `Access-Control-Allow-Origin`.
- **MongoDB Atlas** : utilisateur dédié aux droits limités, liste d'adresses IP autorisées.
- **HTTPS** obligatoire en production.
- **Secrets** (jeton TMDB, `JWT_SECRET`, URI MongoDB) uniquement dans les variables d'environnement, jamais dans Git ni dans le client.
- **Journalisation** des opérations et des échecs, sans mot de passe, jeton ni secret.

---

## 13. Application cliente

React + Vite + Chart.js, qui consomme uniquement notre API (jamais TMDB directement).

| Page | Contenu |
|---|---|
| Accueil | À l'affiche au Canada, tendances du jour, bientôt en salle |
| Catalogue | Filtres, tri, tableau paginé, date de mise à jour |
| Fiche film | Détails, affiche, distribution, « Tu aimeras aussi », bouton « Ajouter à ma liste » |
| Ma liste | Films gardés par l'utilisateur |
| Statistiques | Indicateurs : nombre de films, note moyenne, genre le plus populaire<br>Graphiques : note par genre, rentabilité par genre, évolution par décennie |
| Admin | Bouton « Lancer », statut du dernier run<br>Indicateurs : dernière exécution, films dans Bronze, taux d'échec<br>Graphiques : films mis à jour par jour, durée du pipeline, erreurs par exécution<br>Gestion des films |

---

## 14. Installation et configuration

### Prérequis
- Node.js 20+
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
```
`MONGODB_URI` est obligatoire ; `PORT` vaut `3000` par défaut et `NODE_ENV` vaut `development` par défaut (`development`, `production` ou `test`). `JWT_SECRET` est obligatoire (32 caractères minimum) ; `JWT_EXPIRES_IN` vaut `1h` par défaut (un nombre suivi de `s`, `m`, `h` ou `d`, par exemple `30m`). `CLIENT_URL` contient l'origine du client autorisée par CORS, ou plusieurs origines séparées par des virgules (par exemple `https://app.exemple.com,http://localhost:5173`), sans chemin ni barre oblique finale ; elle vaut `http://localhost:5173` par défaut et elle est obligatoire quand `NODE_ENV` vaut `production`. `TRUST_PROXY_HOPS` est le nombre de proxys de confiance devant l'API (entier ≥ 0) : `0` par défaut, obligatoire quand `NODE_ENV` vaut `production` (`1` derrière le proxy de l'hébergeur, `0` si l'API est exposée directement).

Les variables du pipeline (voir la section 10) sont aussi présentes dans `.env.example` et validées par Joi : `PYTHON_BIN` vaut `python3` par défaut (mettre `python` sous Windows) ; `PIPELINE_SCRIPT` vaut `pipeline/run.py` par défaut (chemin relatif au dossier de l'API) ; `PIPELINE_TIMEOUT_MS` vaut `7200000` (2 h) par défaut, entier ≥ 1000 ; `PIPELINE_CRON_ENABLED` vaut `false` par défaut et n'accepte que `true` ou `false` ; `TMDB_API_KEY` est facultative et transmise au script Python. La fréquence du cron est fixée dans le code : `CRON_SCHEDULE` n'est pas une variable utilisée, et l'interpréteur se configure avec `PYTHON_BIN` plutôt que `PYTHON_PATH`. Le lancement manuel est protégé par un jeton JWT admin : il n'y a plus de clé `ADMIN_PIPELINE_KEY`.

Variables prévues pour les autres fonctionnalités du projet, à intégrer progressivement :
```env
# TMDB
TMDB_READ_TOKEN=
TMDB_REGION=CA
TMDB_LANGUAGE=fr-CA

# Import initial
IMPORT_TARGET=150000
```

### Installation
```bash
# API
npm install

# Pipeline Python
cd pipeline
pip install -r requirements.txt

# Client
cd ../client
npm install
```

### Lancement en développement
```bash
# API (http://localhost:3000, Swagger sur /docs)
npm run start:dev

# Client (http://localhost:5173)
cd client && npm run dev

# Vérification du script de test Python (sans collecte réelle)
python3 pipeline/test_run.py

# Le futur pipeline complet utilisera pipeline/run.py lorsqu'il sera intégré
```

### Environnements
| Environnement | Fichier | Base |
|---|---|---|
| Développement | `.env.development` | Base de développement |
| Test | `.env.test` | Base de test (vidée avant les tests) |
| Production | Variables de l'hébergeur | Base de production |

---

## 15. Tests

| Type | Outil | Commande |
|---|---|---|
| Unitaires et e2e (fonctionnels + sécurité) | Jest + Supertest | `npm run test` / `npm run test:e2e` |
| Couverture (≥ 70 % du code serveur) | Jest | `npm run test:cov` |
| Charge | k6 | `k6 run tests/load/movies.js` |
| Routes | Postman | `docs/postman/BookMyMovie.postman_collection.json` |

Scénarios de sécurité testés : route admin sans jeton (401), avec un jeton user (403), entrée invalide (400), tentative d'injection NoSQL (400), trop de requêtes (429).

Les tests de sécurité (`test/security/`) n'ont besoin ni de MongoDB ni du fichier `.env` : `npm run test:e2e -- security`.

---

## 16. Déploiement

| Composant | Hébergement |
|---|---|
| Base de données | MongoDB Atlas |
| API + pipeline Python | Render ou Railway (Dockerfile Node + Python), HTTPS inclus |
| Client | Vercel ou Netlify, HTTPS inclus |
| CI/CD | GitHub Actions : tests à chaque push, déploiement seulement si les tests passent |

### Lancement en production
```bash
npm run build
npm run start:prod
```

**URL de l'API** : _à compléter_
**URL du client** : _à compléter_

---

## 17. Limites et biais

- Données remplies par la communauté TMDB : erreurs et valeurs manquantes possibles.
- Beaucoup de budgets et de recettes inconnus : la question Q2 porte sur un sous-ensemble.
- Surreprésentation des films américains populaires.
- Notes provenant seulement des utilisateurs de TMDB.
- Les analyses sur l'affiche et les tendances dépendent du nombre de jours de collecte.
- Limite de 512 Mo du plan gratuit d'Atlas : volume fixé à 150 000 films.

---

## 18. Feuille de route

### Sprint 1 — Base du projet et données
- [ ] Validation du sujet et de la définition d'une observation
- [ ] Dépôt, GitHub Projects, branches
- [ ] Jeton TMDB et tests d'appels
- [x] MongoDB Atlas, utilisateur limité, `.env.example`
- [ ] Import initial des films dans Bronze
- [ ] Squelette NestJS (`/api/v1`, Swagger)
- [ ] Squelette React

### Sprint 2 — Nettoyage et API
- [ ] `clean.py` (Bronze → Silver)
- [ ] `gold.py` (Silver → Gold)
- [ ] Notebook EDA
- [ ] Authentification JWT et rôles
- [ ] CRUD des films (filtres, tris, pagination, recherche)
- [ ] Routes `/stats` et `/lists`
- [ ] Index MongoDB

### Sprint 3 — Automatisation, recommandations et site
- [ ] Cron de chaque nuit
- [ ] Exécution du Python depuis NestJS + `pipeline_runs`
- [ ] `recommend.py` + route de recommandations
- [ ] Routes admin et « Ma liste »
- [ ] Pages utilisateur et graphiques
- [ ] Tableau admin
- [ ] Sécurité (throttler, helmet, CORS, validation, injection NoSQL)
- [ ] Tests Jest fonctionnels et de sécurité

### Sprint 4 — Validation, déploiement et remise
- [ ] `evaluate.py` (validation du modèle)
- [ ] Dockerfile et déploiement HTTPS
- [ ] GitHub Actions
- [ ] Tests de charge k6 + rapport
- [ ] Collection Postman et Swagger complets
- [ ] Rapport de projet, rapport d'analyse, présentation
- [ ] Vidéo de démo client et vidéo technique

---

## 19. Crédits et licence des données

Ce projet utilise l'API TMDB mais n'est ni approuvé ni certifié par TMDB.
Données fournies par [The Movie Database (TMDB)](https://www.themoviedb.org/), pour un usage non commercial.

Projet scolaire réalisé dans le cadre du cours 420-514 au Cégep Marie-Victorin.