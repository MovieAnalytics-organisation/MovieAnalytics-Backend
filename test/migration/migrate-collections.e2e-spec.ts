import { Types } from 'mongoose';
import { migrateCollections } from '../../scripts/migrate-collections';
import { InMemoryDatabase } from '../support/in-memory-database';

const CALCULATED_AT = new Date('2026-12-04T08:00:00.000Z');
const USER_ID = new Types.ObjectId();

const PIPELINE_MOVIE = {
  _id: 20,
  title: 'Iron Man',
  releaseDate: new Date('2008-04-30T00:00:00.000Z'),
  year: 2008,
  decade: 2000,
  genres: ['Action'],
  language: 'en',
  voteAverage: 7.7,
  voteCount: 29000,
  popularity: 85,
  posterPath: null,
  updatedAt: CALCULATED_AT,
};
const MANUAL_MOVIE = {
  _id: 999,
  title: 'Film manuel ',
  releaseDate: null,
  genres: [],
  director: 'Marie Tremblay',
  isManual: true,
  updatedAt: CALCULATED_AT,
};
const DRAMA = { genre: 'Drame', movieCount: 900, averagePopularity: null };
const KPIS = {
  totalMovies: 2,
  topGenre: 'Drame',
  nowPlayingDate: null,
  parameters: { minVotes: 100, minRating: 7, topLanguageSelection: 'test' },
  updatedAt: CALCULATED_AT,
};
const CORRELATION = {
  genre: null,
  minVotes: 100,
  maxSampleSize: 2000,
  correlation: { pearson: 0.2, spearman: null, n: 2 },
  data: [{ tmdbId: 20, title: 'Iron Man', popularity: 85, voteAverage: 7.7 }],
  updatedAt: CALCULATED_AT,
};

function oldCollections() {
  return {
    movies_bronze: [20, 30].map((id) => ({
      _id: id,
      raw: { id, title: `Film ${id}`, list: 'valeur TMDB' },
      fetchedAt: CALCULATED_AT,
      runId: id === 20 ? new Types.ObjectId() : null,
    })),
    daily_lists_bronze: ['now_playing', 'upcoming'].map((list) => ({
      _id: new Types.ObjectId(),
      list,
      date: '2026-12-04',
      region: 'CA',
      page: 1,
      raw: { results: [] },
    })),
    movies_silver: [{ ...PIPELINE_MOVIE }, { ...MANUAL_MOVIE }],
    daily_lists_silver: ['now_playing', 'trending'].map((list) => ({
      _id: new Types.ObjectId(),
      movieId: 20,
      date: '2026-12-04',
      list,
      rank: 1,
    })),
    gold_genres: [{ _id: new Types.ObjectId(), ...DRAMA }],
    gold_languages: [
      { _id: new Types.ObjectId(), language: 'en', movieCount: 1 },
    ],
    gold_popularity_rating: [
      { _id: new Types.ObjectId(), ...CORRELATION },
      { _id: new Types.ObjectId(), ...CORRELATION, genre: 'Drame' },
    ],
    gold_kpis: [{ _id: new Types.ObjectId(), ...KPIS }],
    watchlists: [
      { _id: new Types.ObjectId(), userId: USER_ID, movieIds: [20, 30] },
    ],
    users: [{ _id: USER_ID, email: 'user@exemple.com', movieIds: [10, 20] }],
    pipeline_runs: [{ _id: new Types.ObjectId(), status: 'success' }],
  };
}

describe('Migration des collections', () => {
  let collections: ReturnType<typeof oldCollections>;
  let database: InMemoryDatabase;
  let lines: string[];

  beforeEach(() => {
    collections = oldCollections();
    database = new InMemoryDatabase({ ...collections });
    lines = [];
  });

  const migrate = (apply: boolean) => {
    lines = [];
    return migrateCollections(database.asDb(), apply, (line) =>
      lines.push(line),
    );
  };
  const stored = (name: string, type?: string) =>
    database.collections[name].filter(
      (document) => type === undefined || document.type === type,
    );

  it('n’écrit rien en simulation et compte ce qui serait copié', async () => {
    await expect(migrate(false)).resolves.toBe(true);

    expect(database.writes).toEqual([]);
    expect(lines).toContain(
      'movies_silver -> silver (movie) : 2 source, 0 identique(s), 0 dans la cible : 2 à copier',
    );
    expect(lines).toContain(
      'watchlists -> users.movieIds : 1 source, 0 présente(s) : 1 à copier',
    );
  });

  it('copie chaque document avec son type', async () => {
    await expect(migrate(true)).resolves.toBe(true);

    expect(stored('bronze', 'movie')).toEqual(
      collections.movies_bronze.map((movie) => ({ ...movie, type: 'movie' })),
    );
    expect(stored('bronze', 'upcoming')).toEqual([
      {
        _id: expect.any(Types.ObjectId),
        type: 'upcoming',
        date: '2026-12-04',
        region: 'CA',
        page: 1,
        raw: { results: [] },
      },
    ]);
    expect(stored('silver', 'trending')).toEqual([
      {
        _id: expect.any(Types.ObjectId),
        type: 'trending',
        movieId: 20,
        date: '2026-12-04',
        rank: 1,
      },
    ]);
    expect(stored('gold', 'genre')).toEqual([
      { _id: expect.any(Types.ObjectId), type: 'genre', ...DRAMA },
    ]);
    expect(stored('gold', 'popularity_rating')).toHaveLength(2);
    expect(stored('gold', 'kpis')).toEqual([
      { _id: expect.any(Types.ObjectId), type: 'kpis', ...KPIS },
    ]);
    expect(lines.filter((line) => line.includes('ÉCART'))).toEqual([]);
  });

  it('garde les films manuels avec leur identifiant et tous leurs champs', async () => {
    await migrate(true);

    expect(stored('silver', 'movie')).toEqual([
      { ...PIPELINE_MOVIE, type: 'movie' },
      { ...MANUAL_MOVIE, type: 'movie' },
    ]);
  });

  it('ajoute les watchlists aux utilisateurs sans perdre ni doubler un film', async () => {
    await migrate(true);

    expect(stored('users')).toEqual([
      { _id: USER_ID, email: 'user@exemple.com', movieIds: [10, 20, 30] },
    ]);
  });

  it('ne modifie ni les anciennes collections ni pipeline_runs', async () => {
    const oldContent = () =>
      JSON.stringify({ ...collections, users: undefined });
    const before = oldContent();

    await migrate(true);

    expect(oldContent()).toBe(before);
    expect(new Set(database.writes)).toEqual(
      new Set(['bronze', 'silver', 'gold', 'users']),
    );
  });

  it('ne crée aucun doublon quand on le relance', async () => {
    await migrate(true);
    const firstResult = JSON.stringify(database.collections);

    await expect(migrate(true)).resolves.toBe(true);

    expect(JSON.stringify(database.collections)).toBe(firstResult);
  });

  it('reprend seulement les changements du pipeline au deuxième lancement', async () => {
    await migrate(true);
    Object.assign(collections.movies_silver[0], { voteCount: 30000 });
    collections.movies_silver.push({ ...PIPELINE_MOVIE, _id: 40 });

    await migrate(false);
    expect(lines).toContain(
      'movies_silver -> silver (movie) : 3 source, 1 identique(s), 2 dans la cible : 2 à copier',
    );

    await expect(migrate(true)).resolves.toBe(true);
    expect(
      stored('silver', 'movie').map((movie) => [movie._id, movie.voteCount]),
    ).toEqual([
      [20, 30000],
      [999, undefined],
      [40, 29000],
    ]);
  });

  it('remplace un document Gold déjà calculé au lieu de le doubler', async () => {
    const existingId = new Types.ObjectId();
    database.collections.gold = [
      { _id: existingId, type: 'kpis', totalMovies: 0 },
    ];

    await expect(migrate(true)).resolves.toBe(true);

    expect(stored('gold', 'kpis')).toEqual([
      { _id: existingId, type: 'kpis', ...KPIS },
    ]);
  });

  it('signale un document présent seulement dans la cible', async () => {
    database.collections.silver = [
      { ...PIPELINE_MOVIE, _id: 50, type: 'movie' },
    ];

    await expect(migrate(true)).resolves.toBe(true);

    expect(lines).toContain(
      'movies_silver -> silver (movie) : 2 source, 2 identique(s), 3 dans la cible : ÉCART : 1 document(s) en plus dans la cible',
    );
  });

  it.each([
    ['movies_silver', { _id: 70, genres: [] }, 'document 70'],
    ['movies_silver', { ...PIPELINE_MOVIE, _id: 71, note: 5 }, 'note'],
    ['movies_silver', { ...PIPELINE_MOVIE, _id: 72, year: '2008' }, 'year'],
    ['movies_bronze', { _id: 73, fetchedAt: CALCULATED_AT }, 'raw'],
    ['daily_lists_silver', { _id: 74, list: 'popular' }, 'popular'],
    ['gold_genres', { _id: new Types.ObjectId(), ...DRAMA }, 'doublon'],
    ['gold_kpis', { _id: new Types.ObjectId(), ...KPIS }, 'doublon'],
    [
      'watchlists',
      { _id: 77, userId: new Types.ObjectId(), movieIds: [] },
      'aucun utilisateur',
    ],
    [
      'watchlists',
      {
        _id: 78,
        userId: USER_ID,
        movieIds: Array.from({ length: 501 }, (_, index) => index),
      },
      '500',
    ],
  ])(
    's’arrête avant toute écriture pour un document invalide de %s (%#)',
    async (source, document, expectedText) => {
      database.collections[source].push(document);

      await expect(migrate(true)).resolves.toBe(false);

      expect(database.writes).toEqual([]);
      const problem = lines.find((line) => line.startsWith(`- ${source}`));
      expect(problem).toContain(`document ${String(document._id)}`);
      expect(problem).toContain(expectedText);
    },
  );
});
