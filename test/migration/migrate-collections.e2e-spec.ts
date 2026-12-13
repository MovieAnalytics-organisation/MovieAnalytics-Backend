import { mongo, Types } from 'mongoose';
import {
  createSchemaIndexes,
  getIndexedModels,
  migrateCollections,
} from '../../scripts/migrate-collections';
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
  title: 'Film manuel',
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

const BACKUP_COUNTS = { bronze: 2, silver: 7 };

function oldCollections(): Record<string, mongo.Document[]> {
  return {
    movies_bronze: [20, 30].map((id) => ({
      _id: id,
      raw: { id, title: `Film ${id}`, poster_path: null },
      fetchedAt: CALCULATED_AT,
      runId: null,
    })),
    movies_silver: [
      { ...PIPELINE_MOVIE },
      { ...PIPELINE_MOVIE, _id: 21, posterPath: NaN, popularity: NaN },
      { ...PIPELINE_MOVIE, _id: 22, title: '' },
      { ...PIPELINE_MOVIE, _id: 23, title: '   ', posterPath: NaN },
      { ...PIPELINE_MOVIE, _id: 24, title: NaN },
      { ...MANUAL_MOVIE },
      { ...MANUAL_MOVIE, _id: 1000, title: ' ', posterPath: NaN },
    ],
    daily_lists_bronze: ['now_playing', 'upcoming'].map((list) => ({
      _id: new Types.ObjectId(),
      list,
      date: '2026-12-04',
      region: 'CA',
      page: 1,
      raw: { results: [] },
    })),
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
    pipeline_runs: [{ _id: new Types.ObjectId(), status: 'succeeded' }],
    bronze: [],
    silver: [],
  };
}

function addIndexes(database: InMemoryDatabase): void {
  const simpleIndexes = (names: string[]) =>
    names.map((name) => ({ name, options: {} }));
  const partialIndex = {
    name: 'genres_1',
    options: { partialFilterExpression: { type: 'movie' } },
  };

  database.indexes.movies_bronze = simpleIndexes(['runId_1', 'fetchedAt_-1']);
  database.indexes.movies_silver = simpleIndexes([
    'genres_1',
    'popularity_-1',
    'title_text',
  ]);
  database.indexes.silver = [partialIndex];
}

describe('Migration des collections', () => {
  let database: InMemoryDatabase;
  let lines: string[];

  beforeEach(() => {
    database = new InMemoryDatabase(oldCollections());
    addIndexes(database);
    for (const model of getIndexedModels()) {
      const { name } = model.collection;
      Object.assign(model.db, { readyState: 1 });
      Object.assign(model.collection, {
        createIndex: (keys: mongo.Document, options: mongo.Document) =>
          database.collection(name).createIndex(keys, options),
      });
    }
  });

  const migrate = (apply: boolean) => {
    lines = [];
    database.writes.length = 0;
    return migrateCollections(database.asDb(), {
      apply,
      report: (line) => lines.push(line),
      createIndexes: createSchemaIndexes,
      backupCounts: BACKUP_COUNTS,
    });
  };
  const stored = (name: string, type: string) =>
    database.collections[name].filter((document) => document.type === type);
  const idsOf = (documents: mongo.Document[]) =>
    documents.map((document) => document._id);

  it('n’écrit rien en simulation et annonce les changements', async () => {
    await expect(migrate(false)).resolves.toBe(true);

    expect(database.writes).toEqual([]);
    expect(lines).toContain('movies_bronze : à renommer en bronze.');
    expect(lines).toContain(
      'movies_silver : 7 films, 7 sans type, 3 sans titre à supprimer.',
    );
    expect(lines).toContain(
      'movies_silver : 3 NaN à remplacer par null dans posterPath.',
    );
    expect(lines).toContain(
      'movies_silver : 1 film(s) manuel(s) sans titre, conservé(s).',
    );
  });

  it('renomme Bronze et ajoute le type à chaque film', async () => {
    const before = oldCollections().movies_bronze;

    await expect(migrate(true)).resolves.toBe(true);

    expect(stored('bronze', 'movie')).toEqual(
      before.map((movie) => ({ ...movie, type: 'movie' })),
    );
    expect(database.collections.movies_bronze).toBeUndefined();
    expect(lines).toContain(
      'bronze : 2 films, 2 attendus, 0 sans type, 0 NaN, 0 sans titre, 0 invalide(s) : OK',
    );
  });

  it('renomme Silver, remplace les NaN et supprime les films sans titre', async () => {
    await migrate(true);

    const movies = stored('silver', 'movie');
    expect(idsOf(movies)).toEqual([20, 21, 999, 1000]);
    expect(movies[0]).toEqual({ ...PIPELINE_MOVIE, type: 'movie' });
    expect(movies[1]).toEqual({
      ...PIPELINE_MOVIE,
      _id: 21,
      type: 'movie',
      posterPath: null,
      popularity: null,
    });
    expect(lines).toContain('silver : 3 film(s) sans titre supprimé(s).');
    expect(lines).toContain(
      'silver : 4 films, 4 attendus, 0 sans type, 0 NaN, 0 sans titre, 0 invalide(s) : OK',
    );
  });

  it('garde les films manuels avec tous leurs champs, même sans titre', async () => {
    await migrate(true);

    expect(stored('silver', 'movie').slice(2)).toEqual([
      { ...MANUAL_MOVIE, type: 'movie' },
      {
        ...MANUAL_MOVIE,
        _id: 1000,
        title: ' ',
        posterPath: null,
        type: 'movie',
      },
    ]);
  });

  it('remplace les anciens index par ceux des schémas', async () => {
    await migrate(true);

    const genres = database.indexes.silver.filter(
      (index) => index.name === 'genres_1',
    );
    expect(genres).toHaveLength(1);
    expect(genres[0].options.partialFilterExpression).toEqual({
      type: 'movie',
    });
    expect(database.indexes.silver).toHaveLength(10);
    expect(database.indexes.bronze).toHaveLength(3);
    expect(database.indexes.gold).toHaveLength(4);
    expect(lines).toContain('Index bronze.runId_1, limité à {"type":"movie"}');
  });

  it('copie les petites collections avec leur type et garde les anciennes', async () => {
    const oldNames = Object.keys(database.collections).filter((name) =>
      /^(gold_|daily_lists_|watchlists|pipeline_runs)/.test(name),
    );
    const oldContent = () =>
      JSON.stringify(oldNames.map((name) => database.collections[name]));
    const before = oldContent();

    await migrate(true);

    expect(oldContent()).toBe(before);
    expect(stored('bronze', 'upcoming')).toHaveLength(1);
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
    expect(database.collections.users[0].movieIds).toEqual([10, 20, 30]);
    expect(lines.filter((line) => line.includes('ÉCART'))).toEqual([]);
  });

  it('ne change rien au deuxième lancement', async () => {
    await migrate(true);
    const content = JSON.stringify([database.collections, database.indexes]);

    await expect(migrate(true)).resolves.toBe(true);

    expect(JSON.stringify([database.collections, database.indexes])).toBe(
      content,
    );
    expect(database.writes).toEqual(['users.updateOne']);
    expect(lines).toContain(
      'movies_silver : déjà renommée en silver, étape sautée.',
    );
  });

  it.each([
    'bronze.updateMany',
    'movies_silver.dropIndex',
    'movies_silver.rename',
    'silver.deleteMany',
    'silver.updateMany',
    'gold.bulkWrite',
    'silver.createIndex',
  ])('reprend correctement après une coupure à %s', async (operation) => {
    const push = database.writes.push.bind(database.writes);
    database.writes.push = (write) => {
      if (write === operation) {
        throw new Error('coupure');
      }
      return push(write);
    };
    await expect(migrate(true)).rejects.toThrow('coupure');
    database.writes.push = push;

    await expect(migrate(true)).resolves.toBe(true);

    expect(idsOf(stored('silver', 'movie'))).toEqual([20, 21, 999, 1000]);
    expect(stored('bronze', 'movie')).toHaveLength(2);
    expect(stored('gold', 'popularity_rating')).toHaveLength(2);
    expect(database.indexes.silver).toHaveLength(10);
  });

  it('garde un document Gold déjà recalculé et signale la différence', async () => {
    const recalculated = { _id: 1, type: 'kpis', ...KPIS, totalMovies: 99 };
    database.collections.gold = [recalculated];

    await expect(migrate(true)).resolves.toBe(true);

    expect(stored('gold', 'kpis')).toEqual([recalculated]);
    expect(lines).toContain(
      'gold_kpis -> gold (kpis) : 1 source, 0 identique(s), 1 dans la cible : ÉCART : 1 différent(s), gardé(s) tel(s) quel(s)',
    );
  });

  it.each([
    ['pipeline en cours', 'pipeline_runs', { status: 'running' }, 'en cours'],
    ['bronze non vide', 'bronze', { _id: 1, type: 'movie' }, 'tous les deux'],
    [
      'sauvegarde dépassée',
      'movies_silver',
      { ...PIPELINE_MOVIE, _id: 60 },
      'Refaites la sauvegarde',
    ],
  ])(
    's’arrête avant toute écriture : %s',
    async (_name, collection, document, expectedText) => {
      database.collections[collection].push(document);

      await expect(migrate(true)).resolves.toBe(false);

      expect(database.writes).toEqual([]);
      expect(lines.at(-1)).toContain(expectedText);
    },
  );

  it.each([
    ['movies_silver', { ...PIPELINE_MOVIE, _id: 71, note: 5 }, 'note'],
    ['movies_silver', { ...PIPELINE_MOVIE, _id: 72, year: '2008' }, 'year'],
    ['movies_silver', { ...PIPELINE_MOVIE, _id: 72, title: 2012 }, 'title'],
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
      const documents = database.collections[source];
      if (source.startsWith('movies_')) {
        documents.pop();
      }
      documents.push(document);

      await expect(migrate(true)).resolves.toBe(false);

      expect(database.writes).toEqual([]);
      const problem = lines.find((line) => line.startsWith(`- ${source}`));
      expect(problem).toContain(`document ${String(document._id)}`);
      expect(problem).toContain(expectedText);
    },
  );
});
