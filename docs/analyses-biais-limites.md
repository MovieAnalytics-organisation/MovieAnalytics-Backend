# MovieAnalytics — Quatre questions d’analyse (Q1 à Q4)

**Projet :** MovieAnalytics-Backend  
**Cours :** 420-514 — Collecte et interprétation de données  


## Contexte et démarche

Le projet analyse des films conservés dans MongoDB selon le processus Bronze → Silver → Gold. Les analyses ci-dessous utilisent les films nettoyés de la collection `silver` (documents de type `movie`), traités avec **pandas** et **NumPy**, puis préparés pour le tableau de bord.

Lors de l'exécution observée, la collection Silver contenait **333 264 films**. Depuis, 5 films sans titre ont été supprimés : elle en contient **333 259** au 13 décembre 2026. Les quatre questions sont définies dans `docs/contrat-api.md`. **Q1 et Q3** sont résumées avec leurs méthodes, résultats et limites ; **Q2 et Q4** sont développées plus en détail pour répondre à la section 3.4 de l'énoncé.

## Q1 — Quels genres de films sont les plus représentés ?

### Objectif, données et méthode

L'objectif est d'identifier les genres les plus fréquents dans le catalogue, afin d'aider l'utilisateur à comprendre l'offre de films et à décider quels genres explorer. L'analyse utilise les films de la collection `silver`, principalement le champ `genres` (liste de genres par film).

Avec **pandas**, le pipeline parcourt les listes de genres de chaque film, construit une `Series`, puis applique **`value_counts()`** pour compter les occurrences par genre. Chaque résultat est enregistré dans la collection `gold` (type `genre`) sous les champs `genre` et `movieCount`. La proportion d'un genre dans le catalogue peut être calculée par `movieCount / totalMovies`.

### Résultats observés

| Genre | Films | Proportion du catalogue (333 264 films) |
| --- | ---: | ---: |
| Drame | 105 061 | 31,52 % |
| Comédie | 67 371 | 20,22 % |
| Documentaire | 64 423 | 19,33 % |
| Romance | 28 866 | 8,66 % |
| Thriller | 28 162 | 8,45 % |

Le pipeline a identifié **19 genres**. Le **Drame** est le genre le plus représenté, suivi de la Comédie et du Documentaire.

### Biais et limites

- Un film peut appartenir à plusieurs genres. **Les proportions par genre ne s'additionnent donc pas nécessairement à 100 %** : il ne faut pas interpréter les genres comme des catégories mutuellement exclusives.
- La distribution reflète les genres disponibles dans le catalogue Silver et non tous les films du monde. Des films peuvent manquer de genre ou être mal catégorisés.
- Le contrat API prévoit des filtres `fromYear`, `toYear` et `language` pour `GET /analytics/genre-distribution`. Le calcul Gold actuel montré dans `gold.py` est **global et non filtré** ; les filtres restent à prendre en charge dans la couche API ou par des résultats Gold adaptés.
- Le diagramme en barres doit avoir une origine à zéro pour éviter de surestimer les différences.

**Conclusion :** la distribution permet d'identifier l'offre dominante et d'orienter la navigation du catalogue. Elle ne mesure ni la qualité des films ni la préférence de l'ensemble du public.

## Q2 — Dans quelles langues originales trouve-t-on le plus de films bien notés ?

### 1. Objectif et utilité

Cette question permet à l'utilisateur de comparer la présence de films bien notés selon leur langue originale. Un simple classement des *nombres* favorise les langues très représentées dans le catalogue. Nous présentons donc également la **proportion** de films bien notés parmi les films admissibles.

L'utilisateur peut ainsi distinguer une langue offrant beaucoup de choix d'une langue présentant une forte proportion de films bien évalués.

### 2. Données utilisées

Source : les films (`type: "movie"`) de la collection `silver`.

Champs : `language` (langue originale), `voteAverage` (note moyenne sur 10), `voteCount` (nombre de votes).

Paramètres définis dans le contrat API pour Q2 :
- `minVotes = 100` par défaut ;
- `minRating = 7` par défaut ;
- `limit = 10` par défaut, au maximum 30 pour la réponse API.

Dans le calcul des KPI , un film est **admissible** à partir de 100 votes et **bien noté** si sa note est d'au moins 7/10.

### 3. Méthode

1. Charger les films Silver dans un `DataFrame` pandas.
2. Convertir `voteAverage` et `voteCount` en valeurs numériques, retirer les valeurs invalides et conserver les notes comprises entre 0 et 10.
3. Conserver les films ayant au moins 100 votes.
4. Grouper les films par `language` avec `value_counts()` pour obtenir `eligibleCount`.
5. Parmi ces films, compter ceux dont `voteAverage >= 7` pour obtenir `highlyRatedCount`.
6. Calculer pour chaque langue : `highlyRatedShare = highlyRatedCount / eligibleCount`.
7. Pour le KPI `topRatedLanguage`, sélectionner les **10 langues avec le plus de films admissibles**, puis retenir celle dont la proportion de films bien notés est la plus élevée. Ce dernier choix est propre au KPI  ; il n'est **pas imposé** par le contrat de l'équipe.

Cette méthode utilise les regroupements et calculs de proportions abordés dans les notes de cours sur pandas et l'EDA.

### 4. Résultats observés

Le classement du KPI a donné :

| Langue originale | Films admissibles | Films bien notés | Proportion |
| --- | ---: | ---: | ---: |
| Japonais (`ja`) | 712 | 424 | 59,55 % |
| Coréen (`ko`) | 352 | 208 | 59,09 % |
| Anglais (`en`) | 12 620 | 2 560 | 20,29 % |
| Français (`fr`) | 1 592 | 307 | 19,28 % |

L'anglais possède le plus **grand nombre** de films bien notés parmi ces langues, mais le japonais a la plus **forte proportion** parmi les 10 langues les plus représentées et devient la valeur du KPI `topRatedLanguage`.

### 5. Biais, limites et précautions

- **Surreprésentation de l'anglais :** un classement par nombre brut favorise mécaniquement les langues avec de nombreux films. Une proportion permet de relativiser cet effet.
- **Petits effectifs :** classer toutes les langues uniquement par proportion peut donner 100 % à une langue représentée par un ou deux films. Dans les résultats initiaux, `mn` obtenait 100 % avec seulement **2 films admissibles**.
- **Sélection des 10 langues :** ce choix évite les très petits effectifs dans le KPI, mais exclut des langues moins représentées qui pourraient avoir de bons résultats. Il ne faut pas interpréter le résultat comme « la meilleure langue du monde ».
- **Biais des votes :** les notes TMDB reflètent les personnes qui votent sur la plateforme, et non l'ensemble du public. Le seuil de 100 votes augmente la quantité d'information par film, sans supprimer ce biais.
- **Divergence technique à corriger :** le calcul Q2 antérieur des documents `language` de `gold` utilise encore **50 votes** et divise les films bien notés par l'ensemble du catalogue de chaque langue. Il **ne correspond pas encore** au calcul Q2 par défaut défini dans le contrat (`minVotes = 100`, dénominateur = films admissibles). Les chiffres ci-dessus proviennent du **KPI de l'issue #34** ; ils ne doivent pas être présentés comme la sortie actuelle de l'endpoint Q2 tant que ce point n'est pas harmonisé.

**Conclusion :** la proportion est utile pour comparer des langues de tailles différentes, mais le résultat dépend du seuil de votes et des langues incluses. Pour le tableau de bord Q2, il convient d'afficher à la fois les nombres, les proportions et les seuils appliqués.

## Q3 — Quels genres obtiennent les meilleures notes moyennes ?

### Objectif, données et méthode

Cette question aide l'utilisateur à comparer l'évaluation des films selon leur genre, au lieu de ne regarder que leur nombre. Elle utilise les films de la collection `silver` et les champs `genres`, `voteAverage`, `voteCount` et `popularity`.

Le pipeline convertit les champs numériques avec **pandas**, écarte les notes et nombres de votes manquants et ne conserve que les films ayant **au moins 100 votes** (`minVotes = 100`). Il utilise ensuite `explode("genres")` et `groupby("genres").agg(...)` pour calculer la **note moyenne**, la **médiane**, le **nombre de films admissibles**, le **nombre total de votes** et la **popularité moyenne** de chaque genre. Les résultats sont mis à jour dans la collection `gold` (type `genre`).

### Résultats observés

| Genre | Note moyenne / 10 | Note médiane / 10 | Films admissibles |
| --- | ---: | ---: | ---: |
| Documentaire | 7,20 | 7,236 | 641 |
| Animation | 6,99 | 7,000 | 1 704 |
| Musique | 6,91 | 6,919 | 554 |
| Histoire | 6,87 | 6,891 | 874 |
| Guerre | 6,80 | 6,800 | 496 |
| Horreur | 5,84 | 5,858 | 2 798 |

Le **Documentaire** a la note moyenne la plus élevée parmi les genres observés ; le genre **Horreur** a une note moyenne plus faible, malgré un nombre plus élevé de films admissibles.

### Biais et limites

- Les notes ne sont attribuées que par les utilisateurs qui votent sur TMDB. Ces personnes ne sont pas nécessairement représentatives du public de tous les films.
- Le seuil de 100 votes améliore la comparabilité mais exclut les films moins connus et réduit l'échantillon.
- Les tailles des groupes diffèrent : **641 documentaires** contre **2 798 films d'horreur** dans cette analyse. Des moyennes provenant de tailles différentes ne sont pas équivalentes en précision.
- Un film peut appartenir à plusieurs genres : il peut donc contribuer à plusieurs moyennes.
- La médiane complète utilement la moyenne en cas de notes extrêmes.
- Le contrat prévoit un paramètre `minVotes` pour `GET /analytics/genre-ratings` ; le pipeline actuel précalcule seulement le seuil de **100 votes**. Les autres seuils devront être gérés lors de l'intégration API.

**Conclusion :** les résultats permettent de repérer des genres généralement mieux évalués dans le catalogue filtré, sans prouver qu'un genre détermine la qualité d'un film.

## Q4 — Existe-t-il une relation entre la popularité et la note moyenne ?

### 1. Objectif et utilité

Cette question cherche à déterminer si les films plus populaires sur TMDB ont tendance à recevoir de meilleures notes. Elle aide l'utilisateur à comprendre si la popularité constitue ou non un indicateur fiable de l'évaluation d'un film.

### 2. Données utilisées

Source : les films (`type: "movie"`) de la collection `silver`.

Champs : `_id` (identifiant TMDB), `title`, `genres`, `voteAverage`, `voteCount`, `popularity`.

Paramètres de l'analyse : `minVotes = 100`; les notes doivent être comprises entre 0 et 10 ; la popularité doit être numérique, finie et non négative. Les valeurs manquantes ou invalides sont écartées.

Après filtrage, **18 846 films** étaient admissibles à l'analyse globale.

### 3. Méthode

1. Charger les colonnes nécessaires dans un `DataFrame` pandas.
2. Convertir les variables numériques, retirer les valeurs non valides et appliquer le seuil de 100 votes.
3. Convertir `popularity` et `voteAverage` en tableaux NumPy avec `to_numpy()`.
4. Calculer **Pearson** à partir de la covariance et des écarts-types :

   `r = covariance(popularity, voteAverage) / (std(popularity) × std(voteAverage))`

5. Calculer **Spearman** en attribuant des rangs aux deux variables avec `rank()` de pandas, puis en appliquant le même calcul de corrélation aux rangs.
6. Calculer les coefficients sur **tous les films admissibles**, globalement et séparément pour chaque genre.
7. Prélever un échantillon reproductible de **2 000 points au maximum** avec `sample(random_state=42)` pour le futur nuage de points. Cet échantillon ne sert **pas** au calcul des coefficients.

Le contrat API prévoit un `sampleSize` de **500 par défaut**, limité à **2 000** ; ce comportement devra être appliqué lors de la lecture par l'API.

### 4. Résultats observés

| Groupe | Films admissibles (`n`) | Pearson | Spearman |
| --- | ---: | ---: | ---: |
| Tous les films | 18 846 | 0,2518 | 0,2487 |
| Action | 3 912 | 0,2852 | 0,3555 |
| Thriller | 4 662 | 0,3739 | 0,4008 |
| Western | 176 | 0,4510 | 0,4027 |
| Téléfilm | 575 | 0,0656 | 0,0967 |

La corrélation globale est **positive mais relativement faible**. Une popularité plus élevée est associée à une note légèrement plus élevée en moyenne, sans constituer une prédiction fiable de la note.

Les coefficients varient selon les genres. Par exemple, la relation mesurée est plus marquée dans le groupe Western que dans le groupe Téléfilm, mais le groupe Western ne contient que 176 films admissibles.

### 5. Biais, limites et précautions

- **Corrélation ≠ causalité :** ces chiffres ne démontrent pas que la popularité fait augmenter les notes, ni l'inverse.
- **Mesure de la popularité :** `popularity` est un indicateur propre à TMDB. Il ne mesure pas directement la qualité artistique ni le nombre total de spectateurs.
- **Distribution asymétrique :** quelques valeurs de popularité élevées peuvent influencer Pearson. Spearman, fondé sur les rangs, complète l'interprétation.
- **Relations non linéaires :** un coefficient proche de zéro n'exclut pas toute relation ; le nuage de points doit être examiné.
- **Effet des sous-groupes :** une corrélation globale peut masquer des situations différentes selon les genres ; nous avons donc calculé les coefficients par genre.
- **Votes insuffisants :** les films de moins de 100 votes sont exclus, ce qui améliore la stabilité de l'analyse mais réduit la représentativité du catalogue complet.
- **Échantillon graphique :** le nuage de points affiche au plus 2 000 films, tandis que les coefficients portent sur les 18 846 films admissibles. L'échantillon sert à la visualisation, pas à l'estimation des coefficients.

**Conclusion :** dans les données observées, il existe une faible association positive entre popularité et note, mais cette relation diffère selon les genres et ne permet pas de conclure à un lien de causalité.

## Lien avec le tableau de bord et le contrat API

| Question | Résultat dans `gold` (`type`) | Route prévue | Visualisation |
| --- | --- | --- | --- |
| Q1 | `genre` | `GET /analytics/genre-distribution` | Barres de distribution des genres |
| Q2 | `language` (à harmoniser avec le seuil de 100 votes) et `kpis` | `GET /analytics/top-rated-languages` | Barres par langue montrant nombre et proportion |
| Q3 | `genre` (moyenne, médiane et effectif) | `GET /analytics/genre-ratings` | Barres des notes moyennes par genre |
| Q4 | `popularity_rating` | `GET /analytics/popularity-rating` | Nuage de points popularité/note, avec coefficients de corrélation |

Les informations concernant les seuils et la date de mise à jour doivent être transmises au client conformément au contrat API. Les analyses sont produites par le pipeline, sans dépendre de l'exécution manuelle d'un notebook.

## Sources du projet et du cours


- Contrat de l'équipe : [`docs/contrat-api.md`](contrat-api.md), sections **5.1 à 5.5**.
- Notes du cours — [pandas](https://github.com/cegepmv/420-514/blob/main/content/10-prep_transfo_data_EDA/5-pandas.md).
- Notes du cours — [fondements statistiques et corrélation](https://github.com/cegepmv/420-514/blob/main/content/10-prep_transfo_data_EDA/7-rappel_fond_stats.md).
- Notes du cours — [EDA, biais, nuages de points et causalité](https://github.com/cegepmv/420-514/blob/main/content/10-prep_transfo_data_EDA/8-EDA.md).
- Résultats affichés lors de l'exécution de `pipeline/gold.py` le **4 décembre 2026**.
