# Tests de régression API — Newman

## Notes de cours (420-514)

- [Serveur de test : Postman, Newman et seeders](https://github.com/cegepmv/420-514/blob/main/content/9-tests/SrvTest.md) : données fictives, collection JSON, commande newman run et intégration continue.
- [Laboratoire serveur de test](https://github.com/cegepmv/420-514/blob/main/content/9-tests/LabConfigSrvTest.md) : base distincte et fichier .env.test.
- [Paramètres de configuration](https://github.com/cegepmv/420-514/blob/main/content/9-tests/Params.md) : variables d'environnement et scripts npm.
- [Laboratoire JWT](https://github.com/cegepmv/420-514/blob/main/content/7-secure-api/LabAuthSecure.md) : connexion et en-tête Bearer.
- [Swagger](https://github.com/cegepmv/420-514/blob/main/content/3-documente-api/Swagger.md) : exploration manuelle et documentation de l'API.

## Exécution locale

Node 24 compatible avec les dépendances du projet, npm et MongoDB local sur le port 27018. Docker est facultatif localement ; la CI utilise un service MongoDB Docker. Ne jamais utiliser Atlas pour les tests.

Si nécessaire, démarrer MongoDB local avec :

```bash
docker run --rm -d --name movieanalytics-regression-mongo -p 127.0.0.1:27018:27017 mongo:7
```

À la racine du projet (serveur de test arrêté) :

```bash
npm ci
npm run test:regression:install
cp .env.test.example .env.test
npm run seed:test
npm run start:test
```

Le seeder TypeScript réinitialise **uniquement** la base locale movieanalytics_test sur 127.0.0.1:27018. Ne pas utiliser cette base pour d'autres données. Les deux comptes et leurs mots de passe sont fictifs. Le seeder et le serveur refusent toute autre URI et tout mode autre que test. Le cron et l'exécution Python sont désactivés. Le serveur écoute exclusivement sur 127.0.0.1:3100. La collection cible ce serveur, jamais le backend habituel.

Dans un deuxième terminal :

```bash
npm run test:regression
```

Ce script appelle la commande newman run avec la collection et l'environnement Postman versionnés. Pour rejouer les tests, arrêter le serveur de test, relancer seed:test puis start:test (les données sont réinitialisées et le compteur de requêtes repart à zéro). Arrêter le serveur avec Ctrl+C. Si Docker a été utilisé exclusivement pour les tests, docker stop movieanalytics-regression-mongo.

## Couverture

32 scénarios et 65 assertions attendues : santé, validation, inscription, connexion, JWT, rôles user/admin, catalogue, statistiques Gold Q1–Q4, historique et statistiques admin, CRUD des films. Les données fictives suivent la structure silver/gold de sprint-2 avec le champ type. Le lancement du pipeline par un utilisateur non autorisé reste testé (403). Les lancements administrateur et leur suivi après exécution ont été retirés : pas de simulation Python ni de collecte réelle. Les scénarios d'historique et de statistiques lisent deux exécutions fictives.

GitHub Actions initialise MongoDB, lance le seeder, démarre NestJS et exécute la commande Newman. Les versions sont verrouillées par les deux package-lock.json.

## Swagger

Sur le serveur de développement ou de test, effectuer POST /api/v1/auth/tokens puis GET /api/v1/users/me sans copier le jeton. L'intercepteur de réponse et preauthorizeApiKey constituent une adaptation nécessaire à l'automatisation demandée, et non un exemple directement fourni par le cours. Ils ne sont actifs que hors production. Après actualisation, l'autorisation persiste jusqu'à expiration ou déconnexion ; le JWT n'est pas renouvelé automatiquement. En production, l'autorisation reste manuelle. Vérification manuelle dans le navigateur ; aucun test node:vm.

## Sécurité des dépendances

Audit local du 13 décembre 2026 : 0 vulnérabilité détectée avec npm audit --omit=dev à la racine ; audit complet du backend : 25 (3 faibles, 19 modérées, 2 élevées, 1 critique) ; audit Newman : 19 (6 modérées, 12 élevées, 1 critique). Ces résultats peuvent évoluer. Newman 6.2.3 est isolé dans test/postman comme dépendance de développement, mais les risques en développement et CI demeurent. Le correctif forcé proposé rétrograde Newman à une version majeure différente ; ne pas appliquer aveuglément npm audit fix --force. Examiner les avis, suivre les correctifs amont, n'exécuter que les collections de confiance et faire valider les risques résiduels par l'équipe avant fusion. Ne pas utiliser de secrets réels dans cet environnement.
