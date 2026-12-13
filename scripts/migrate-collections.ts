import { mongo, Mongoose, Schema } from 'mongoose';
import { Bronze, BronzeSchema } from '../src/collect/schemas/bronze.schema';
import {
  DAILY_LISTS,
  DailyListBronzeSchema,
} from '../src/collect/schemas/daily-list-bronze.schema';
import { MovieBronzeSchema } from '../src/collect/schemas/movie-bronze.schema';
import { DailyListSilverSchema } from '../src/lists/schemas/daily-list-silver.schema';
import { MovieSilverSchema } from '../src/movies/schemas/movie-silver.schema';
import { Silver, SilverSchema } from '../src/movies/schemas/silver.schema';
import { GoldGenreSchema } from '../src/stats/schemas/gold-genre.schema';
import { GoldKpisSchema } from '../src/stats/schemas/gold-kpis.schema';
import { GoldLanguageSchema } from '../src/stats/schemas/gold-language.schema';
import { GoldPopularityRatingSchema } from '../src/stats/schemas/gold-popularity-rating.schema';
import { Gold, GoldSchema } from '../src/stats/schemas/gold.schema';
import { MAX_SAVED_MOVIES } from '../src/users/schemas/user.schema';

const BATCH_SIZE = 500;
const MAX_REPORTED_PROBLEMS = 10;
const BYTES_PER_MEGABYTE = 1024 * 1024;

type StoredDocument = mongo.Document;
type Report = (line: string) => void;

interface CopyRule {
  source: string;
  target: string;
  types: readonly string[];
  key: readonly string[];
}

interface TypeCount {
  source: number;
  identical: number;
}

interface Inspection {
  counts: Map<string, TypeCount>;
  problems: string[];
  newBytes: number;
}

const COPY_RULES: CopyRule[] = [
  {
    source: 'movies_bronze',
    target: 'bronze',
    types: ['movie'],
    key: ['_id'],
  },
  {
    source: 'daily_lists_bronze',
    target: 'bronze',
    types: DAILY_LISTS,
    key: ['date', 'region', 'page'],
  },
  {
    source: 'movies_silver',
    target: 'silver',
    types: ['movie'],
    key: ['_id'],
  },
  {
    source: 'daily_lists_silver',
    target: 'silver',
    types: DAILY_LISTS,
    key: ['movieId', 'date'],
  },
  { source: 'gold_genres', target: 'gold', types: ['genre'], key: ['genre'] },
  {
    source: 'gold_languages',
    target: 'gold',
    types: ['language'],
    key: ['language'],
  },
  {
    source: 'gold_popularity_rating',
    target: 'gold',
    types: ['popularity_rating'],
    key: ['genre', 'minVotes'],
  },
  { source: 'gold_kpis', target: 'gold', types: ['kpis'], key: [] },
];

function strictSchema(schema: Schema): Schema {
  return schema.clone().set('strict', 'throw');
}

function createValidationModels() {
  const validator = new Mongoose();
  validator.set('autoCreate', false);
  validator.set('autoIndex', false);

  const bronze = validator.model(Bronze.name, strictSchema(BronzeSchema));
  const silver = validator.model(Silver.name, strictSchema(SilverSchema));
  const gold = validator.model(Gold.name, strictSchema(GoldSchema));

  bronze.discriminator(
    'bronze_movie',
    strictSchema(MovieBronzeSchema),
    'movie',
  );
  silver.discriminator(
    'silver_movie',
    strictSchema(MovieSilverSchema),
    'movie',
  );
  for (const list of DAILY_LISTS) {
    bronze.discriminator(
      `bronze_${list}`,
      strictSchema(DailyListBronzeSchema),
      list,
    );
    silver.discriminator(
      `silver_${list}`,
      strictSchema(DailyListSilverSchema),
      list,
    );
  }
  gold.discriminator('gold_genre', strictSchema(GoldGenreSchema), 'genre');
  gold.discriminator(
    'gold_language',
    strictSchema(GoldLanguageSchema),
    'language',
  );
  gold.discriminator(
    'gold_popularity_rating',
    strictSchema(GoldPopularityRatingSchema),
    'popularity_rating',
  );
  gold.discriminator('gold_kpis', strictSchema(GoldKpisSchema), 'kpis');

  return { bronze, silver, gold };
}

const validationModels = createValidationModels();

function hasSameType(original: unknown, converted: unknown): boolean {
  if (original === null || original === undefined) {
    return original === converted;
  }
  if (Array.isArray(original)) {
    return (
      Array.isArray(converted) &&
      original.every((value, index) => hasSameType(value, converted[index]))
    );
  }
  return (
    typeof original === typeof converted &&
    original instanceof Date === converted instanceof Date
  );
}

function toTargetDocument(
  rule: CopyRule,
  document: StoredDocument,
): StoredDocument {
  if (rule.types !== DAILY_LISTS) {
    return { ...document, type: rule.types[0] };
  }
  const { list, ...fields } = document;
  return { ...fields, type: list };
}

function withoutId(document: StoredDocument): StoredDocument {
  const { _id, ...fields } = document;
  return fields;
}

function keyFilter(rule: CopyRule, document: StoredDocument): StoredDocument {
  const fields = rule.key.map((field) => [field, document[field] ?? null]);
  return { type: document.type, ...Object.fromEntries(fields) };
}

function toText(document: StoredDocument): string {
  return mongo.BSON.EJSON.stringify(document);
}

async function findSchemaProblem(
  rule: CopyRule,
  document: StoredDocument,
): Promise<string | null> {
  if (!rule.types.includes(document.type)) {
    return `type de liste inconnu : ${String(document.type)}`;
  }

  const model = validationModels[rule.target as keyof typeof validationModels];

  try {
    const validated = new model(document);
    await validated.validate();
    const converted: StoredDocument = validated.toObject();
    const wrongField = Object.keys(document).find(
      (field) => !hasSameType(document[field], converted[field]),
    );
    return wrongField ? `mauvais type pour le champ ${wrongField}` : null;
  } catch (error) {
    return (error as Error).message.slice(0, 300);
  }
}

async function* readBatches(
  collection: mongo.Collection,
): AsyncGenerator<StoredDocument[]> {
  let batch: StoredDocument[] = [];

  for await (const document of collection.find({})) {
    batch.push(document);
    if (batch.length === BATCH_SIZE) {
      yield batch;
      batch = [];
    }
  }
  if (batch.length > 0) {
    yield batch;
  }
}

async function findCopies(
  db: mongo.Db,
  rule: CopyRule,
  documents: StoredDocument[],
): Promise<Map<string, StoredDocument>> {
  const filter = rule.key.includes('_id')
    ? {
        _id: { $in: documents.map((document) => document._id) },
        type: rule.types[0],
      }
    : { $or: documents.map((document) => keyFilter(rule, document)) };
  const copies = await db.collection(rule.target).find(filter).toArray();

  return new Map(copies.map((copy) => [toText(keyFilter(rule, copy)), copy]));
}

async function inspectCollection(
  db: mongo.Db,
  rule: CopyRule,
): Promise<Inspection> {
  const counts = new Map<string, TypeCount>(
    rule.types.map((type) => [type, { source: 0, identical: 0 }]),
  );
  const problems: string[] = [];
  const knownKeys = new Set<string>();
  let newBytes = 0;

  for await (const batch of readBatches(db.collection(rule.source))) {
    const documents = batch.map((document) => toTargetDocument(rule, document));
    const copies = await findCopies(db, rule, documents);

    for (const document of documents) {
      const key = toText(keyFilter(rule, document));
      let problem = await findSchemaProblem(rule, document);

      if (!rule.key.includes('_id')) {
        if (knownKeys.has(key)) {
          problem ??= `doublon de la clé ${key}`;
        }
        knownKeys.add(key);
      }
      if (problem) {
        problems.push(
          `${rule.source}, document ${String(document._id)} : ${problem}`,
        );
        continue;
      }

      const count = counts.get(document.type)!;
      const copy = copies.get(key);
      count.source += 1;
      if (!copy) {
        newBytes += mongo.BSON.calculateObjectSize(document);
      } else if (toText(withoutId(copy)) === toText(withoutId(document))) {
        count.identical += 1;
      }
    }
  }

  return { counts, problems, newBytes };
}

async function copyCollection(db: mongo.Db, rule: CopyRule): Promise<void> {
  for await (const batch of readBatches(db.collection(rule.source))) {
    const operations = batch.map((document) => {
      const copy = toTargetDocument(rule, document);
      return {
        replaceOne: {
          filter: keyFilter(rule, copy),
          replacement: withoutId(copy),
          upsert: true,
        },
      };
    });
    await db.collection(rule.target).bulkWrite(operations, { ordered: false });
  }
}

async function inspectWatchlists(db: mongo.Db): Promise<Inspection> {
  const count: TypeCount = { source: 0, identical: 0 };
  const problems: string[] = [];

  for await (const watchlist of db.collection('watchlists').find({})) {
    const user = await db
      .collection('users')
      .findOne({ _id: watchlist.userId }, { projection: { movieIds: 1 } });
    const movieIds: unknown = watchlist.movieIds;
    let problem: string | null = null;

    if (!user) {
      problem = 'aucun utilisateur pour ce userId';
    } else if (!Array.isArray(movieIds) || !movieIds.every(Number.isInteger)) {
      problem = 'movieIds doit être une liste de nombres entiers';
    } else {
      const savedIds: number[] = user.movieIds ?? [];
      const allIds = new Set([...savedIds, ...movieIds]);
      if (allIds.size > MAX_SAVED_MOVIES) {
        problem = `plus de ${MAX_SAVED_MOVIES} films pour cet utilisateur`;
      } else if (user.movieIds && allIds.size === new Set(savedIds).size) {
        count.identical += 1;
      }
    }

    if (problem) {
      problems.push(
        `watchlists, document ${String(watchlist._id)} : ${problem}`,
      );
    } else {
      count.source += 1;
    }
  }

  return { counts: new Map([['movieIds', count]]), problems, newBytes: 0 };
}

async function copyWatchlists(db: mongo.Db): Promise<void> {
  for await (const watchlist of db.collection('watchlists').find({})) {
    await db
      .collection('users')
      .updateOne(
        { _id: watchlist.userId },
        { $addToSet: { movieIds: { $each: watchlist.movieIds } } },
      );
  }
}

async function inspectEverything(
  db: mongo.Db,
  report: Report,
): Promise<Map<string, Inspection>> {
  const inspections = new Map<string, Inspection>();

  for (const rule of COPY_RULES) {
    report(`Vérification de ${rule.source}...`);
    inspections.set(rule.source, await inspectCollection(db, rule));
  }
  report('Vérification de watchlists...');
  inspections.set('watchlists', await inspectWatchlists(db));

  return inspections;
}

function reportProblems(
  inspections: Map<string, Inspection>,
  report: Report,
): boolean {
  const problems = [...inspections.values()].flatMap(
    (inspection) => inspection.problems,
  );
  if (problems.length === 0) {
    return false;
  }

  report(`Migration arrêtée : ${problems.length} document(s) en erreur.`);
  for (const problem of problems.slice(0, MAX_REPORTED_PROBLEMS)) {
    report(`- ${problem}`);
  }
  if (problems.length > MAX_REPORTED_PROBLEMS) {
    report(`- et ${problems.length - MAX_REPORTED_PROBLEMS} autre(s)`);
  }
  return true;
}

async function reportCounts(
  db: mongo.Db,
  inspections: Map<string, Inspection>,
  apply: boolean,
  report: Report,
): Promise<boolean> {
  let isComplete = true;

  for (const rule of COPY_RULES) {
    for (const [type, count] of inspections.get(rule.source)!.counts) {
      const total = await db.collection(rule.target).countDocuments({ type });
      const missing = count.source - count.identical;
      const extra = total - count.source;
      const notes: string[] = [];

      if (missing > 0) {
        isComplete = false;
        notes.push(
          apply
            ? `ÉCART : ${missing} manquant(s) ou différent(s)`
            : `${missing} à copier`,
        );
      }
      if (extra > 0) {
        notes.push(`ÉCART : ${extra} document(s) en plus dans la cible`);
      }
      report(
        `${rule.source} -> ${rule.target} (${type}) : ${count.source} source, ${count.identical} identique(s), ${total} dans la cible : ${notes.join(', ') || 'OK'}`,
      );
    }
  }

  const watchlists = inspections.get('watchlists')!.counts.get('movieIds')!;
  const missingLists = watchlists.source - watchlists.identical;
  if (missingLists > 0) {
    isComplete = false;
  }
  const watchlistNote = apply
    ? `ÉCART : ${missingLists} manquante(s)`
    : `${missingLists} à copier`;
  report(
    `watchlists -> users.movieIds : ${watchlists.source} source, ${watchlists.identical} présente(s) : ${missingLists > 0 ? watchlistNote : 'OK'}`,
  );

  return isComplete;
}

function toMegabytes(bytes: number): string {
  return (bytes / BYTES_PER_MEGABYTE).toFixed(1);
}

async function reportSize(
  db: mongo.Db,
  inspections: Map<string, Inspection>,
  report: Report,
): Promise<void> {
  const { dataSize, indexSize } = await db.stats();
  const newBytes = [...inspections.values()].reduce(
    (total, inspection) => total + inspection.newBytes,
    0,
  );
  report(
    `Taille actuelle : ${toMegabytes(dataSize)} Mo de données et ${toMegabytes(indexSize)} Mo d'index.`,
  );
  report(
    `À ajouter : environ ${toMegabytes(newBytes)} Mo de données, sans compter les nouveaux index.`,
  );
}

export async function migrateCollections(
  db: mongo.Db,
  apply: boolean,
  report: Report,
): Promise<boolean> {
  report(
    apply
      ? 'Mode écriture : les anciennes collections ne sont pas modifiées.'
      : 'Mode simulation : rien ne sera écrit.',
  );

  const before = await inspectEverything(db, report);
  if (reportProblems(before, report)) {
    return false;
  }
  await reportSize(db, before, report);

  if (!apply) {
    await reportCounts(db, before, apply, report);
    return true;
  }

  for (const rule of COPY_RULES) {
    report(`Copie de ${rule.source}...`);
    await copyCollection(db, rule);
  }
  report('Copie de watchlists...');
  await copyWatchlists(db);

  const after = await inspectEverything(db, report);
  const hasProblems = reportProblems(after, report);
  const isComplete = await reportCounts(db, after, apply, report);
  report(
    isComplete && !hasProblems
      ? 'Migration terminée : tous les documents sont copiés.'
      : 'Migration incomplète : relancez le script après avoir corrigé les écarts.',
  );
  return isComplete && !hasProblems;
}

function describeError(error: unknown): string {
  if (!(error instanceof Error)) {
    return 'erreur inconnue';
  }
  const { code } = error as { code?: unknown };
  return typeof code === 'number' ? `${error.name}, code ${code}` : error.name;
}

async function main(): Promise<void> {
  const report: Report = (line) => process.stdout.write(`${line}\n`);
  const options = process.argv.slice(2);
  const apply = options.includes('--apply');
  const hasUnknownOption = options.some(
    (option) => option !== '--apply' && option !== '--dry-run',
  );

  if (hasUnknownOption || (apply && options.includes('--dry-run'))) {
    report('Options permises : --dry-run (par défaut) ou --apply.');
    process.exitCode = 1;
    return;
  }

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    report('MONGODB_URI est obligatoire.');
    process.exitCode = 1;
    return;
  }

  let client: mongo.MongoClient | undefined;
  try {
    client = new mongo.MongoClient(uri);
    await client.connect();
    const isSuccessful = await migrateCollections(client.db(), apply, report);
    process.exitCode = isSuccessful ? 0 : 1;
  } catch (error) {
    report(`Migration interrompue (${describeError(error)}).`);
    process.exitCode = 1;
  } finally {
    await client?.close();
  }
}

if (require.main === module) {
  void main();
}
