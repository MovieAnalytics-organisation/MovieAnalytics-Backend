import { getModelToken } from '@nestjs/mongoose';
import request from 'supertest';
import {
  MovieSilver,
  MovieSilverSchema,
} from '../../src/movies/schemas/movie-silver.schema';
import { Silver, SilverSchema } from '../../src/movies/schemas/silver.schema';
import {
  GoldGenre,
  GoldGenreSchema,
} from '../../src/stats/schemas/gold-genre.schema';
import {
  GoldKpis,
  GoldKpisSchema,
} from '../../src/stats/schemas/gold-kpis.schema';
import {
  GoldLanguage,
  GoldLanguageSchema,
} from '../../src/stats/schemas/gold-language.schema';
import {
  GoldPopularityRating,
  GoldPopularityRatingSchema,
} from '../../src/stats/schemas/gold-popularity-rating.schema';
import { Gold, GoldSchema } from '../../src/stats/schemas/gold.schema';
import { StatsModule } from '../../src/stats/stats.module';
import {
  createSecurityTestApp,
  SecurityTestApp,
} from '../security/security-test-app';
import { InMemoryModel } from '../support/in-memory-model';

const STATS_ROUTE = '/api/v1/stats';
const CALCULATED_AT = '2026-12-04T08:00:00.000Z';

const KPIS = {
  totalMovies: 333264,
  ratedMovies: 21000,
  averageRating: 6.48,
  mostRepresentedGenre: 'Drame',
  topRatedLanguage: 'ja',
  topGenre: 'Drame',
  nowPlayingCount: null,
  nowPlayingDate: null,
  parameters: {
    minVotes: 100,
    minRating: 7,
    topLanguageSelection: 'highestShareAmongTop10EligibleLanguages',
  },
};

const DRAMA = {
  genre: 'Drame',
  movieCount: 900,
  averageRating: 6.7,
  medianRating: 6.8,
  ratedMovieCount: 300,
  totalVotes: 50000,
  averagePopularity: 12.5,
  minVotes: 100,
};
const ACTION = { ...DRAMA, genre: 'Action', movieCount: 400 };
const ANIMATION = {
  ...DRAMA,
  genre: 'Animation',
  movieCount: 200,
  averageRating: 7.1,
};

const ENGLISH = {
  language: 'en',
  movieCount: 1000,
  wellRatedCount: 200,
  percentage: 20,
};
const JAPANESE = {
  language: 'ja',
  movieCount: 300,
  wellRatedCount: 90,
  percentage: 30,
};
const ICELANDIC = {
  language: 'is',
  movieCount: 1,
  wellRatedCount: 1,
  percentage: 100,
};

const GLOBAL_CORRELATION = {
  genre: null,
  minVotes: 100,
  maxSampleSize: 2000,
  correlation: { pearson: 0.21, spearman: 0.25, n: 21000 },
  data: [{ tmdbId: 20, title: 'Iron Man', popularity: 85, voteAverage: 7.7 }],
};
const DRAMA_CORRELATION = {
  ...GLOBAL_CORRELATION,
  genre: 'Drame',
  correlation: { pearson: 0.1, spearman: 0.12, n: 300 },
  data: [],
};

describe('Statistiques : routes /stats', () => {
  let testApp: SecurityTestApp;
  let kpisModel: InMemoryModel;
  let genreModel: InMemoryModel;
  let languageModel: InMemoryModel;
  let popularityRatingModel: InMemoryModel;
  let aggregate: jest.Mock;
  let countDocuments: jest.Mock;

  beforeEach(async () => {
    const updatedAt = new Date(CALCULATED_AT);
    kpisModel = new InMemoryModel(GoldKpisSchema, [
      { _id: 'kpis', type: 'kpis', ...KPIS, updatedAt },
    ]);
    genreModel = new InMemoryModel(GoldGenreSchema, [
      { _id: 'genre-1', type: 'genre', ...DRAMA, updatedAt },
      { _id: 'genre-2', type: 'genre', ...ANIMATION, updatedAt },
      { _id: 'genre-3', type: 'genre', ...ACTION, updatedAt },
    ]);
    languageModel = new InMemoryModel(GoldLanguageSchema, [
      { _id: 'language-1', type: 'language', ...ICELANDIC },
      { _id: 'language-2', type: 'language', ...ENGLISH },
      { _id: 'language-3', type: 'language', ...JAPANESE },
    ]);
    popularityRatingModel = new InMemoryModel(GoldPopularityRatingSchema, [
      {
        _id: 'correlation-1',
        type: 'popularity_rating',
        ...DRAMA_CORRELATION,
        updatedAt,
      },
      {
        _id: 'correlation-2',
        type: 'popularity_rating',
        ...GLOBAL_CORRELATION,
        updatedAt,
      },
    ]);

    aggregate = jest.fn().mockResolvedValue([]);
    countDocuments = jest.fn().mockResolvedValue(12);

    testApp = await createSecurityTestApp(
      [StatsModule],
      [
        {
          provider: getModelToken(Gold.name),
          useValue: new InMemoryModel(GoldSchema),
        },
        {
          provider: getModelToken(Silver.name),
          useValue: new InMemoryModel(SilverSchema),
        },
        {
          provider: getModelToken(MovieSilver.name),
          useValue: Object.assign(new InMemoryModel(MovieSilverSchema), {
            aggregate,
            countDocuments,
          }),
        },
        { provider: getModelToken(GoldKpis.name), useValue: kpisModel },
        { provider: getModelToken(GoldGenre.name), useValue: genreModel },
        { provider: getModelToken(GoldLanguage.name), useValue: languageModel },
        {
          provider: getModelToken(GoldPopularityRating.name),
          useValue: popularityRatingModel,
        },
      ],
    );
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  const getStats = (
    path: string,
    query: Record<string, string | number> = {},
  ) =>
    request(testApp.app.getHttpServer())
      .get(`${STATS_ROUTE}/${path}`)
      .query(query);

  describe('GET /stats/kpis', () => {
    it('renvoie les indicateurs sans jeton et sans _id', async () => {
      const response = await getStats('kpis');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ ...KPIS, updatedAt: CALCULATED_AT });
    });

    it('répond 404 en Problem Details avant le premier calcul', async () => {
      kpisModel.documents.length = 0;

      const response = await getStats('kpis');

      expect(response.status).toBe(404);
      expect(response.headers['content-type']).toMatch(
        /application\/problem\+json/,
      );
      expect(response.body.detail).toBe(
        'Les indicateurs ne sont pas encore calculés. Lancez le pipeline.',
      );
    });
  });

  describe('GET /stats/genres', () => {
    const withDate = (genre: typeof DRAMA) => ({
      ...genre,
      updatedAt: CALCULATED_AT,
    });

    it('classe les genres par note moyenne, puis par nom', async () => {
      const response = await getStats('genres');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        data: [withDate(ANIMATION), withDate(ACTION), withDate(DRAMA)],
        updatedAt: CALCULATED_AT,
      });
    });

    it('classe les genres par nombre de films', async () => {
      const response = await getStats('genres', { sortBy: 'movieCount' });

      expect(response.body.data).toEqual([
        withDate(DRAMA),
        withDate(ACTION),
        withDate(ANIMATION),
      ]);
    });

    it('donne une date nulle quand les indicateurs sont absents', async () => {
      kpisModel.documents.length = 0;

      const response = await getStats('genres');

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(3);
      expect(response.body.updatedAt).toBeNull();
    });
  });

  describe('GET /stats/languages', () => {
    it('classe les langues par nombre de films bien notés', async () => {
      const response = await getStats('languages');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        data: [ENGLISH, JAPANESE, ICELANDIC],
        updatedAt: CALCULATED_AT,
      });
    });

    it.each([
      ['percentage', { sortBy: 'percentage' }, [ICELANDIC, JAPANESE, ENGLISH]],
      ['minMovies', { minMovies: 300 }, [ENGLISH, JAPANESE]],
      ['limit', { limit: 1 }, [ENGLISH]],
    ])('applique %s', async (_name, query, expectedLanguages) => {
      const response = await getStats('languages', query);

      expect(response.status).toBe(200);
      expect(response.body.data).toEqual(expectedLanguages);
    });
  });

  describe('GET /stats/popularity-rating', () => {
    it('renvoie la corrélation globale sans paramètre', async () => {
      const response = await getStats('popularity-rating');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        ...GLOBAL_CORRELATION,
        updatedAt: CALCULATED_AT,
      });
    });

    it('renvoie la corrélation du genre demandé', async () => {
      const response = await getStats('popularity-rating', { genre: 'Drame' });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        ...DRAMA_CORRELATION,
        updatedAt: CALCULATED_AT,
      });
    });

    it('répond 404 pour un genre sans donnée', async () => {
      const response = await getStats('popularity-rating', {
        genre: 'Western',
      });

      expect(response.status).toBe(404);
      expect(response.body.detail).toBe(
        'Aucune donnée popularité/note pour le genre « Western ».',
      );
    });

    it('répond 404 avant le premier calcul', async () => {
      popularityRatingModel.documents.length = 0;

      const response = await getStats('popularity-rating');

      expect(response.status).toBe(404);
      expect(response.body.detail).toBe(
        'Les données popularité/note ne sont pas encore calculées. Lancez le pipeline.',
      );
    });
  });

  describe('avec les filtres du tableau de bord', () => {
    it.each(['kpis', 'genres', 'languages', 'popularity-rating'])(
      'lit seulement les films de silver pour /stats/%s',
      async (path) => {
        const response = await getStats(path, {
          genre: 'Drame',
          language: 'fr',
        });

        expect(response.status).toBe(200);
        expect(aggregate).toHaveBeenCalled();
        for (const [pipeline] of aggregate.mock.calls) {
          expect(pipeline[0]).toEqual({
            $match: { type: 'movie', genres: 'Drame', language: 'fr' },
          });
        }
      },
    );

    it('recalcule les indicateurs pour les langues assez représentées', async () => {
      languageModel.documents.push({
        _id: 'genre-4',
        type: 'genre',
        language: 'xx',
        movieCount: 5000,
      });
      aggregate.mockResolvedValue([{ ratedMovies: 4, averageRating: 6.456 }]);

      const response = await getStats('kpis', { minMovies: 300 });

      expect(countDocuments).toHaveBeenCalledWith({
        type: 'movie',
        language: { $in: ['en', 'ja'] },
      });
      expect(response.body).toEqual({
        ...KPIS,
        totalMovies: 12,
        ratedMovies: 4,
        averageRating: 6.46,
        updatedAt: CALCULATED_AT,
      });
    });
  });

  it.each([
    ['genres', { sortBy: 'genre' }],
    ['languages', { sortBy: 'language' }],
    ['languages', { limit: 0 }],
    ['languages', { minMovies: -1 }],
    ['popularity-rating', { genre: 'a'.repeat(51) }],
  ])('répond 400 pour /stats/%s avec %j', async (path, query) => {
    const response = await getStats(path, query);

    expect(response.status).toBe(400);
    expect(response.body.errors).toHaveLength(1);
  });
});
