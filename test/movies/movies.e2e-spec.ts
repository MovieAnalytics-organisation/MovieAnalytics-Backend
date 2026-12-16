import { getModelToken } from '@nestjs/mongoose';
import request from 'supertest';
import { MoviesModule } from '../../src/movies/movies.module';
import {
  MovieSilver,
  MovieSilverSchema,
} from '../../src/movies/schemas/movie-silver.schema';
import { Silver, SilverSchema } from '../../src/movies/schemas/silver.schema';
import {
  createSecurityTestApp,
  SecurityTestApp,
} from '../security/security-test-app';
import { InMemoryModel, StoredDocument } from '../support/in-memory-model';

const MOVIES_ROUTE = '/api/v1/movies';

const PIPELINE_DATE = new Date('2026-12-04T08:00:00.000Z');
const LATEST_PIPELINE_DATE = new Date('2026-12-05T08:00:00.000Z');

function silverMovies(): StoredDocument[] {
  return [
    {
      _id: 10,
      type: 'movie',
      title: 'Le Fabuleux Voyage',
      releaseDate: new Date('2001-04-25T00:00:00.000Z'),
      year: 2001,
      decade: 2000,
      genres: ['Comédie', 'Romance'],
      language: 'fr',
      voteAverage: 7.9,
      voteCount: 11000,
      popularity: 40,
      posterPath: '/voyage.jpg',
      updatedAt: PIPELINE_DATE,
    },
    {
      _id: 20,
      type: 'movie',
      title: 'Iron Man',
      releaseDate: new Date('2008-04-30T00:00:00.000Z'),
      year: 2008,
      decade: 2000,
      genres: ['Action', 'Aventure'],
      language: 'en',
      voteAverage: 7.7,
      voteCount: 29000,
      popularity: 85,
      posterPath: '/iron-man.jpg',
      updatedAt: LATEST_PIPELINE_DATE,
    },
    {
      _id: 30,
      type: 'movie',
      title: 'Iron Sky',
      releaseDate: new Date('2012-04-04T00:00:00.000Z'),
      year: 2012,
      decade: 2010,
      genres: ['Action', 'Comédie'],
      language: 'en',
      voteAverage: 5.7,
      voteCount: 1200,
      popularity: 12,
      posterPath: null,
      updatedAt: PIPELINE_DATE,
    },
    {
      _id: 40,
      type: 'movie',
      title: 'Film sans date',
      releaseDate: null,
      year: null,
      decade: null,
      genres: [],
      language: 'fr',
      voteAverage: 0,
      voteCount: 0,
      popularity: 12,
      posterPath: null,
      updatedAt: PIPELINE_DATE,
    },
  ];
}

describe('Films : routes /movies', () => {
  let testApp: SecurityTestApp;
  let movieModel: InMemoryModel;
  let adminToken: string;
  let userToken: string;

  beforeEach(async () => {
    movieModel = new InMemoryModel(MovieSilverSchema, silverMovies(), {
      baseSchema: SilverSchema,
      type: 'movie',
    });
    testApp = await createSecurityTestApp(
      [MoviesModule],
      [
        {
          provider: getModelToken(Silver.name),
          useValue: new InMemoryModel(SilverSchema),
        },
        { provider: getModelToken(MovieSilver.name), useValue: movieModel },
      ],
    );
    const admin = await testApp.userModel.addUser('admin@exemple.com', 'admin');
    const user = await testApp.userModel.addUser('user@exemple.com', 'user');
    adminToken = testApp.signToken({ sub: admin.id, role: 'admin' });
    userToken = testApp.signToken({ sub: user.id, role: 'user' });
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  const server = () => testApp.app.getHttpServer();
  const listMovies = (query: Record<string, string | number> = {}) =>
    request(server()).get(MOVIES_ROUTE).query(query);
  const idsOf = (response: request.Response): number[] =>
    response.body.data.map((movie: { tmdbId: number }) => movie.tmdbId);

  describe('GET /movies', () => {
    it('liste les films sans jeton, du plus populaire au moins populaire', async () => {
      const response = await listMovies();

      expect(response.status).toBe(200);
      expect(idsOf(response)).toEqual([20, 10, 30, 40]);
      expect(response.body.meta).toEqual({
        page: 1,
        limit: 20,
        total: 4,
        totalPages: 1,
        updatedAt: '2026-12-05T08:00:00.000Z',
      });
    });

    it('expose tmdbId à la place de _id avec les champs du pipeline', async () => {
      const response = await listMovies({ limit: 1 });

      expect(response.body.data).toEqual([
        {
          tmdbId: 20,
          title: 'Iron Man',
          releaseDate: '2008-04-30T00:00:00.000Z',
          year: 2008,
          decade: 2000,
          genres: ['Action', 'Aventure'],
          language: 'en',
          voteAverage: 7.7,
          voteCount: 29000,
          popularity: 85,
          posterPath: '/iron-man.jpg',
          updatedAt: '2026-12-05T08:00:00.000Z',
        },
      ]);
    });

    it.each([
      ['q', { q: 'iron' }, [20, 30]],
      ['genre', { genre: 'Comédie' }, [10, 30]],
      ['language', { language: 'fr' }, [10, 40]],
      ['year', { year: 2008 }, [20]],
      ['minRating', { minRating: 7.7 }, [20, 10]],
      ['minVotes', { minVotes: 1200 }, [20, 10, 30]],
      ['genre et language', { genre: 'Action', language: 'en' }, [20, 30]],
      ['year sans résultat', { year: 1950 }, []],
    ])('filtre par %s', async (_name, query, expectedIds) => {
      const response = await listMovies(query);

      expect(response.status).toBe(200);
      expect(idsOf(response)).toEqual(expectedIds);
      expect(response.body.meta.total).toBe(expectedIds.length);
    });

    it.each([
      ['popularity', [30, 40, 10, 20]],
      ['-voteAverage', [10, 20, 30, 40]],
      ['voteCount', [40, 30, 10, 20]],
      ['-releaseDate', [30, 20, 10, 40]],
    ])('trie par %s', async (sort, expectedIds) => {
      const response = await listMovies({ sort });

      expect(response.status).toBe(200);
      expect(idsOf(response)).toEqual(expectedIds);
    });

    it('pagine les résultats', async () => {
      const response = await listMovies({ page: 2, limit: 3 });

      expect(idsOf(response)).toEqual([40]);
      expect(response.body.meta).toMatchObject({
        page: 2,
        limit: 3,
        total: 4,
        totalPages: 2,
      });
    });

    it('renvoie une liste vide quand aucun film n’est enregistré', async () => {
      movieModel.documents.length = 0;

      const response = await listMovies();

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        data: [],
        meta: { page: 1, limit: 20, total: 0, totalPages: 0, updatedAt: null },
      });
    });

    it.each([
      ['limit', { limit: 101 }],
      ['page', { page: 0 }],
      ['sort', { sort: 'title' }],
      ['language', { language: 'français' }],
      ['paramètre inconnu', { type: 'movie' }],
    ])('répond 400 pour une valeur refusée : %s', async (_name, query) => {
      const response = await listMovies(query);

      expect(response.status).toBe(400);
      expect(response.headers['content-type']).toMatch(
        /application\/problem\+json/,
      );
      expect(response.body.errors).toHaveLength(1);
    });
  });

  describe('GET /movies/:tmdbId', () => {
    it('renvoie le film demandé sans jeton', async () => {
      const response = await request(server()).get(`${MOVIES_ROUTE}/40`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        tmdbId: 40,
        title: 'Film sans date',
        releaseDate: null,
        year: null,
        decade: null,
        genres: [],
        language: 'fr',
        voteAverage: 0,
        voteCount: 0,
        popularity: 12,
        posterPath: null,
        updatedAt: '2026-12-04T08:00:00.000Z',
      });
    });

    it('répond 404 en Problem Details pour un film absent', async () => {
      const response = await request(server()).get(`${MOVIES_ROUTE}/999`);

      expect(response.status).toBe(404);
      expect(response.body).toEqual({
        type: 'about:blank',
        title: 'Ressource introuvable',
        status: 404,
        detail: "Aucun film avec l'identifiant TMDB 999.",
        instance: `${MOVIES_ROUTE}/999`,
      });
    });

    it('répond 400 pour un identifiant qui n’est pas un nombre', async () => {
      const response = await request(server()).get(`${MOVIES_ROUTE}/abc`);

      expect(response.status).toBe(400);
      expect(response.body.detail).toBe('tmdbId doit être un nombre entier.');
    });
  });

  describe('Écriture réservée à l’admin', () => {
    const asAdmin = (test: request.Test) =>
      test.set('Authorization', `Bearer ${adminToken}`);

    it.each([
      ['POST', () => request(server()).post(MOVIES_ROUTE)],
      ['PATCH', () => request(server()).patch(`${MOVIES_ROUTE}/20`)],
      ['DELETE', () => request(server()).delete(`${MOVIES_ROUTE}/20`)],
    ])(
      'refuse %s sans jeton (401) et avec le rôle user (403)',
      async (_method, send) => {
        const withoutToken = await send();
        const asUser = await send().set('Authorization', `Bearer ${userToken}`);

        expect(withoutToken.status).toBe(401);
        expect(asUser.status).toBe(403);
        expect(movieModel.documents).toEqual(silverMovies());
      },
    );

    it('crée un film manuel avec l’année calculée, puis le rend consultable', async () => {
      const response = await asAdmin(request(server()).post(MOVIES_ROUTE)).send(
        {
          tmdbId: 50,
          title: 'Nouveau film',
          releaseDate: '2020-02-03',
          genres: ['Drame'],
        },
      );

      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        tmdbId: 50,
        title: 'Nouveau film',
        releaseDate: '2020-02-03T00:00:00.000Z',
        year: 2020,
        decade: null,
        runtime: null,
        genres: ['Drame'],
        keywords: [],
        director: null,
        cast: [],
        certificationCA: null,
        language: null,
        budget: null,
        revenue: null,
        roi: null,
        voteAverage: 0,
        voteCount: 0,
        popularity: 0,
        posterPath: null,
        recommendations: [],
        isManual: true,
        updatedAt: expect.any(String),
      });

      const found = await request(server()).get(`${MOVIES_ROUTE}/50`);
      expect(found.status).toBe(200);
      expect(found.body).toEqual(response.body);
    });

    it('répond 409 quand l’identifiant TMDB existe déjà', async () => {
      const response = await asAdmin(request(server()).post(MOVIES_ROUTE)).send(
        { tmdbId: 20, title: 'Doublon' },
      );

      expect(response.status).toBe(409);
      expect(response.body.detail).toBe(
        "Un film avec l'identifiant TMDB 20 existe déjà.",
      );
      expect(movieModel.documents).toEqual(silverMovies());
    });

    it('répond 400 quand le titre manque', async () => {
      const response = await asAdmin(request(server()).post(MOVIES_ROUTE)).send(
        { tmdbId: 50 },
      );

      expect(response.status).toBe(400);
      expect(movieModel.documents).toHaveLength(4);
    });

    it('modifie seulement les champs envoyés et marque le film comme manuel', async () => {
      const before = await request(server()).get(`${MOVIES_ROUTE}/20`);

      const response = await asAdmin(
        request(server()).patch(`${MOVIES_ROUTE}/20`),
      ).send({ title: 'Iron Man (modifié)', releaseDate: '2009-01-02' });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        ...before.body,
        title: 'Iron Man (modifié)',
        releaseDate: '2009-01-02T00:00:00.000Z',
        year: 2009,
        isManual: true,
        updatedAt: expect.any(String),
      });
      expect(response.body.updatedAt).not.toBe(before.body.updatedAt);
    });

    it('supprime seulement le film demandé', async () => {
      const response = await asAdmin(
        request(server()).delete(`${MOVIES_ROUTE}/20`),
      );

      expect(response.status).toBe(204);
      expect(movieModel.documents.map((movie) => movie._id)).toEqual([
        10, 30, 40,
      ]);
    });

    it('répond 404 pour la modification ou la suppression d’un film absent', async () => {
      const updated = await asAdmin(
        request(server()).patch(`${MOVIES_ROUTE}/999`),
      ).send({ title: 'Absent' });
      const deleted = await asAdmin(
        request(server()).delete(`${MOVIES_ROUTE}/999`),
      );

      expect(updated.status).toBe(404);
      expect(deleted.status).toBe(404);
      expect(movieModel.documents).toEqual(silverMovies());
    });
  });
});
