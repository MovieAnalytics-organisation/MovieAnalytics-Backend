import http from 'k6/http';
import { check, sleep } from 'k6';

// Adresse de l'API (locale par défaut, ou l'API déployée avec -e BASE_URL=...)
const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000/api/v1';

// Les routes testées : un nom lisible pour le rapport + le chemin
const ROUTES = [
  { name: 'GET /movies (liste)', path: '/movies?limit=20&sort=-popularity' },
  { name: 'GET /movies (filtres)', path: '/movies?genre=Drame&minRating=7&limit=20' },
  { name: 'GET /movies/:tmdbId', path: null }, // identifiant fourni par setup()
  { name: 'GET /stats/kpis', path: '/stats/kpis' },
  { name: 'GET /stats/genres', path: '/stats/genres' },
  { name: 'GET /stats/languages', path: '/stats/languages' },
];

// Un seuil par route : k6 affiche ainsi le temps de chacune séparément
const thresholdsParRoute = {};
for (const route of ROUTES) {
  thresholdsParRoute[`http_req_duration{name:${route.name}}`] = ['p(95)<500'];
}

export const options = {
  // Montée en charge : 20 utilisateurs, puis 50, puis arrêt
  stages: [
    { duration: '30s', target: 20 },
    { duration: '1m', target: 20 },
    { duration: '30s', target: 50 },
    { duration: '30s', target: 0 },
  ],
  // Critères de réussite
  thresholds: {
    http_req_failed: ['rate<0.01'],   // moins de 1 % d'erreurs
    http_req_duration: ['p(95)<500'], // 95 % des réponses en moins de 500 ms
    ...thresholdsParRoute,
  },
};

// Exécuté une seule fois avant le test : trouver un film qui existe vraiment
export function setup() {
  const res = http.get(`${BASE_URL}/movies?limit=1&sort=-popularity`);
  const tmdbId = res.json('data.0.tmdbId');
  if (!tmdbId) {
    throw new Error("Aucun film trouvé : l'API est-elle démarrée ?");
  }
  return { tmdbId };
}

// Ce que fait chaque utilisateur virtuel, en boucle
export default function (data) {
  for (const route of ROUTES) {
    const path = route.path ?? `/movies/${data.tmdbId}`;
    const res = http.get(`${BASE_URL}${path}`, { tags: { name: route.name } });
    check(res, { [`${route.name} répond 200`]: (r) => r.status === 200 });
  }

  sleep(1); // pause d'une seconde, comme un vrai utilisateur
}