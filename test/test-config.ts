// Configuration commune au seeder et au serveur de test.
const uri = process.env.MONGODB_URI;
if (
  process.env.NODE_ENV !== 'test' ||
  uri !== 'mongodb://127.0.0.1:27018/movieanalytics_test' ||
  process.env.PORT !== '3100' ||
  !process.env.JWT_SECRET ||
  process.env.JWT_SECRET.length < 32
) {
  throw new Error('Configuration de test invalide. Vérifiez .env.test. Atlas est interdit.');
}

// Aucune collecte réelle ni tâche planifiée pendant les tests.
process.env.PIPELINE_CRON_ENABLED = 'false';
process.env.TMDB_API_KEY = '';
process.env.PYTHON_BIN = '/__movieanalytics_test_disabled__/python';
process.env.PIPELINE_SCRIPT = '/__movieanalytics_test_disabled__/pipeline.py';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.TRUST_PROXY_HOPS = '0';

export const testMongoUri = uri;
