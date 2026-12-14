import { testMongoUri } from '../test-config';
import { mongo } from 'mongoose';
import { hash } from 'bcrypt';

async function seed() {
  const client = new mongo.MongoClient(testMongoUri, {
    serverSelectionTimeoutMS: 8000,
  });
  try {
    await client.connect();
    const db = client.db('movieanalytics_test');
    // Réinitialiser uniquement la base locale dédiée aux tests.
    await db.dropDatabase();
    // Identifiants fictifs, identiques à test.postman_environment.json.
    const userEmail = 'newman-user@example.test';
    const adminEmail = 'newman-admin@example.test';
    const userPassword = 'NewmanTestUser123!';
    const adminPassword = 'NewmanTestAdmin123!';
    const now = new Date();
    await db.collection('users').insertMany([
      { email: userEmail, passwordHash: await hash(userPassword, 4), role: 'user', movieIds: [], createdAt: now },
      { email: adminEmail, passwordHash: await hash(adminPassword, 4), role: 'admin', movieIds: [], createdAt: now },
    ]);
    await db.collection<mongo.Document & { _id: number }>('silver').insertMany([
      { type: 'movie', _id: 51401, title: 'Film test A', genres: ['Drame'], language: 'fr', voteAverage: 7, voteCount: 100, popularity: 10, updatedAt: now },
      { type: 'movie', _id: 51402, title: 'Film test B', genres: ['Drame'], language: 'fr', voteAverage: 8, voteCount: 100, popularity: 20, updatedAt: now },
    ]);
    await db.collection('gold').insertOne({ type: 'kpis', totalMovies: 2, ratedMovies: 2, averageRating: 7.5, mostRepresentedGenre: 'Drame', topRatedLanguage: 'fr', updatedAt: now });
    await db.collection('gold').insertOne({ type: 'genre', genre: 'Drame', movieCount: 2, averageRating: 7.5, ratedMovieCount: 2, minVotes: 100, updatedAt: now });
    await db.collection('gold').insertOne({ type: 'language', language: 'fr', movieCount: 2, wellRatedCount: 2, percentage: 100, updatedAt: now });
    await db.collection('gold').insertOne({
      type: 'popularity_rating',
      genre: null, minVotes: 100, maxSampleSize: 2000, correlation: { pearson: 1, spearman: 1, n: 2 },
      data: [
        { tmdbId: 51401, title: 'Film test A', popularity: 10, voteAverage: 7 },
        { tmdbId: 51402, title: 'Film test B', popularity: 20, voteAverage: 8 },
      ], updatedAt: now,
    });
    const startedAt = new Date(now.getTime() - 1000);
    await db.collection('pipeline_runs').insertMany([
      { type: 'full', trigger: 'manual', status: 'succeeded', startedAt, endedAt: now, durationMs: 1000, exitCode: 0, counts: { fetched: 2, inserted: 2, updated: 0, rejected: 0 }, errorMessages: [] },
      { type: 'full', trigger: 'manual', status: 'failed', startedAt, endedAt: now, durationMs: 1000, exitCode: 1, counts: null, errorMessages: ['Échec fictif'] },
    ]);

    console.log('Données fictives initialisées dans movieanalytics_test.');
  } finally {
    await client.close();
  }
}

void seed().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
