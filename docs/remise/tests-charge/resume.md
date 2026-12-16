# Tests de charge (k6) — résumé

Script : `test/load/test-charge.js`. Les fichiers de ce dossier sont des copies des résultats versionnés dans `test/load/` (commit `fa436e65`, 14 décembre 2026).

Le script appelle en boucle 6 routes publiques en lecture : `GET /movies` (liste), `GET /movies` (avec filtres), `GET /movies/:tmdbId`, `GET /stats/kpis`, `GET /stats/genres` et `GET /stats/languages`. Il attend 1 seconde entre deux tours.

Critères de réussite :

- moins de 1 % d'erreurs ;
- 95 % des réponses en moins de 500 ms (p95), au total et pour chaque route.

## Résultats

| Essai | Fichiers | Utilisateurs (max) | Requêtes | Débit | Erreurs | Médiane | p95 | Seuil p95 < 500 ms |
|---|---|---|---|---|---|---|---|---|
| Montée de 20 à 50 utilisateurs | `resume-charge.json`, `rapport-charge.html` | 50 | 7 969 | 52,8 req/s | 0 % | 44 ms | 959 ms | Échoué (toutes les routes, p95 de 953 à 964 ms) |
| 10 utilisateurs | `resume-charge-10vus.json`, `rapport-charge-10vus.html` | 10 | 2 203 | 35,9 req/s | 0 % | 41 ms | 832 ms | Échoué au total ; 5 routes sur 6 réussies (p95 de 53 à 88 ms), `GET /stats/languages` échoue (p95 1 147 ms) |

Toutes les vérifications « répond 200 » ont réussi (7 968 et 2 202 ; la requête de préparation n'en a pas).

## Lecture

- L'API n'a renvoyé aucune erreur, même avec 50 utilisateurs.
- La moitié des réponses arrivent en moins de 45 ms. Le p95 élevé vient d'une minorité de réponses lentes (jusqu'à 2,1 s).
- Avec 10 utilisateurs, seule la route `GET /stats/languages` dépasse 500 ms.
- Le serveur testé (API locale ou déployée) et la commande exacte de l'essai à 10 utilisateurs ne sont pas notés dans les fichiers.

## Relancer

k6 doit être installé (https://grafana.com/docs/k6/latest/set-up/install-k6/). L'API doit tourner et contenir des films.

```bash
k6 run test/load/test-charge.js
k6 run -e BASE_URL=https://adresse-de-l-api/api/v1 test/load/test-charge.js
k6 run --summary-export docs/remise/tests-charge/resume-charge.json test/load/test-charge.js
```

Dans les fichiers JSON (`--summary-export`), un seuil marqué `true` est un seuil **échoué**.
