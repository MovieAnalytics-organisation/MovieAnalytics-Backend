import { Model, mongo, Mongoose, Schema } from 'mongoose';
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
const STORAGE_LIMIT_IN_MEGABYTES = 512;
const BACKUP_COUNTS = { bronze: 333305, silver: 333264 };

type StoredDocument = mongo.Document;
type Report = (line: string) => void;

interface CopyRule {
  source: string;
  target: string;
  types: readonly string[];
  key: readonly string[];
}

interface FilmCollection {
  source: string;
  target: 'bronze' | 'silver';
  indexesToDrop: readonly string[] | 'all';
}

interface FilmScan {
  total: number;
  nanFields: Map<string, number>;
  untitledIds: unknown[];
  untitledManualCount: number;
  problems: string[];
}

interface FilmStep {
  collection: FilmCollection;
  isRenamed: boolean;
  scan: FilmScan;
}

export interface MigrationOptions {
  apply: boolean;
  report: Report;
  createIndexes: () => Promise<void>;
  backupCounts?: { bronze: number; silver: number };
}

interface TypeCount {
  source: number;
  found: number;
  identical: number;
}

interface Inspection {
  counts: Map<string, TypeCount>;
  problems: string[];
}

class MigrationStop extends Error {}

const FILM_COLLECTIONS: FilmCollection[] = [
  {
    source: 'movies_bronze',
    target: 'bronze',
    indexesToDrop: ['runId_1', 'fetchedAt_-1'],
  },
  { source: 'movies_silver', target: 'silver', indexesToDrop: 'all' },
];

const COPY_RULES: CopyRule[] = [
  {
    source: 'daily_lists_bronze',
    target: 'bronze',
    types: DAILY_LISTS,
    key: ['date', 'region', 'page'],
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

const validator = new Mongoose();
validator.set('autoCreate', false);
validator.set('autoIndex', false);

function createValidationModels() {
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

export function getIndexedModels(): Model<unknown>[] {
  return Object.values(validationModels).flatMap((model) => [
    model,
    ...Object.values(model.discriminators ?? {}),
  ]) as Model<unknown>[];
}

export async function createSchemaIndexes(): Promise<void> {
  for (const model of getIndexedModels()) {
    await model.createIndexes();
  }
}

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
  target: string,
  document: StoredDocument,
): Promise<string | null> {
  const model = validationModels[target as keyof typeof validationModels];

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
  const filter = {
    $or: documents.map((document) => keyFilter(rule, document)),
  };
  const copies = await db.collection(rule.target).find(filter).toArray();

  return new Map(copies.map((copy) => [toText(keyFilter(rule, copy)), copy]));
}

async function inspectCollection(
  db: mongo.Db,
  rule: CopyRule,
): Promise<Inspection> {
  const counts = new Map<string, TypeCount>(
    rule.types.map((type) => [type, { source: 0, found: 0, identical: 0 }]),
  );
  const problems: string[] = [];
  const knownKeys = new Set<string>();

  for await (const batch of readBatches(db.collection(rule.source))) {
    const documents = batch.map((document) => toTargetDocument(rule, document));
    const copies = await findCopies(db, rule, documents);

    for (const document of documents) {
      const key = toText(keyFilter(rule, document));
      let problem = rule.types.includes(document.type)
        ? await findSchemaProblem(rule.target, document)
        : `type de liste inconnu : ${String(document.type)}`;

      if (knownKeys.has(key)) {
        problem ??= `doublon de la clé ${key}`;
      }
      knownKeys.add(key);
      if (problem) {
        problems.push(
          `${rule.source}, document ${String(document._id)} : ${problem}`,
        );
        continue;
      }

      const count = counts.get(document.type)!;
      const copy = copies.get(key);
      count.source += 1;
      if (copy) {
        count.found += 1;
        if (toText(withoutId(copy)) === toText(withoutId(document))) {
          count.identical += 1;
        }
      }
    }
  }

  return { counts, problems };
}

async function copyCollection(db: mongo.Db, rule: CopyRule): Promise<void> {
  for await (const batch of readBatches(db.collection(rule.source))) {
    const documents = batch.map((document) => toTargetDocument(rule, document));
    const copies = await findCopies(db, rule, documents);
    const operations = documents
      .filter((document) => !copies.has(toText(keyFilter(rule, document))))
      .map((document) => ({
        replaceOne: {
          filter: keyFilter(rule, document),
          replacement: withoutId(document),
          upsert: true,
        },
      }));
    if (operations.length > 0) {
      await db
        .collection(rule.target)
        .bulkWrite(operations, { ordered: false });
    }
  }
}

async function inspectWatchlists(db: mongo.Db): Promise<Inspection> {
  const count: TypeCount = { source: 0, found: 0, identical: 0 };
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
        count.found += 1;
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

  return { counts: new Map([['movieIds', count]]), problems };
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

async function inspectCopies(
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

function stopOnProblems(problems: string[], report: Report): void {
  if (problems.length === 0) {
    return;
  }

  for (const problem of problems.slice(0, MAX_REPORTED_PROBLEMS)) {
    report(`- ${problem}`);
  }
  if (problems.length > MAX_REPORTED_PROBLEMS) {
    report(`- et ${problems.length - MAX_REPORTED_PROBLEMS} autre(s)`);
  }
  throw new MigrationStop(`${problems.length} document(s) en erreur.`);
}

async function checkNoRunningPipeline(db: mongo.Db): Promise<void> {
  const runningCount = await db
    .collection('pipeline_runs')
    .countDocuments({ status: 'running' });
  if (runningCount > 0) {
    throw new MigrationStop('une exécution du pipeline est en cours.');
  }
}

async function isAlreadyRenamed(
  db: mongo.Db,
  { source, target }: FilmCollection,
  backupCount: number,
): Promise<boolean> {
  const sourceCount = await db.collection(source).countDocuments({});
  const targetCount = await db.collection(target).countDocuments({});

  if (sourceCount > 0 && targetCount > 0) {
    throw new MigrationStop(
      `${source} et ${target} contiennent tous les deux des documents.`,
    );
  }
  if (sourceCount === 0 && targetCount === 0) {
    throw new MigrationStop(`aucun document dans ${source} ni dans ${target}.`);
  }
  if (sourceCount > 0 && sourceCount !== backupCount) {
    throw new MigrationStop(
      `${source} contient ${sourceCount} documents, mais la sauvegarde en contient ${backupCount}. Refaites la sauvegarde.`,
    );
  }
  return sourceCount === 0;
}

function isBlankTitle(title: unknown): boolean {
  return (
    title === null ||
    title === undefined ||
    (typeof title === 'string' && title.trim() === '')
  );
}

async function scanFilms(
  db: mongo.Db,
  name: string,
  target: string,
): Promise<FilmScan> {
  const scan: FilmScan = {
    total: 0,
    nanFields: new Map(),
    untitledIds: [],
    untitledManualCount: 0,
    problems: [],
  };
  const films = db.collection(name).find({ type: { $in: ['movie', null] } });

  for await (const film of films) {
    const corrected: StoredDocument = { ...film, type: 'movie' };
    scan.total += 1;

    if (target === 'silver') {
      for (const [field, value] of Object.entries(film)) {
        if (Number.isNaN(value)) {
          corrected[field] = null;
          scan.nanFields.set(field, (scan.nanFields.get(field) ?? 0) + 1);
        }
      }
      if (isBlankTitle(corrected.title)) {
        if (film.isManual === true) {
          scan.untitledManualCount += 1;
        } else {
          scan.untitledIds.push(film._id);
        }
        continue;
      }
    }

    const problem = await findSchemaProblem(target, corrected);
    if (problem) {
      scan.problems.push(`${name}, document ${String(film._id)} : ${problem}`);
    }
  }

  return scan;
}

async function prepareFilmSteps(
  db: mongo.Db,
  backupCounts: { bronze: number; silver: number },
  report: Report,
): Promise<FilmStep[]> {
  const steps: FilmStep[] = [];

  for (const collection of FILM_COLLECTIONS) {
    const { source, target } = collection;
    const isRenamed = await isAlreadyRenamed(
      db,
      collection,
      backupCounts[target],
    );
    const name = isRenamed ? target : source;

    report(`Vérification de ${name}...`);
    const scan = await scanFilms(db, name, target);
    const untypedCount = await db
      .collection(name)
      .countDocuments({ type: null });

    report(
      isRenamed
        ? `${source} : déjà renommée en ${target}, étape sautée.`
        : `${source} : à renommer en ${target}.`,
    );
    report(
      `${name} : ${scan.total} films, ${untypedCount} sans type, ${scan.untitledIds.length} sans titre à supprimer.`,
    );
    for (const [field, count] of scan.nanFields) {
      report(`${name} : ${count} NaN à remplacer par null dans ${field}.`);
    }
    if (scan.untitledManualCount > 0) {
      report(
        `${name} : ${scan.untitledManualCount} film(s) manuel(s) sans titre, conservé(s).`,
      );
    }
    steps.push({ collection, isRenamed, scan });
  }

  return steps;
}

async function renameFilmCollection(
  db: mongo.Db,
  { source, target, indexesToDrop }: FilmCollection,
  report: Report,
): Promise<void> {
  const collection = db.collection(source);

  for (const { name } of await collection.listIndexes().toArray()) {
    const isConflicting =
      indexesToDrop === 'all' || indexesToDrop.includes(name);
    if (name !== '_id_' && isConflicting) {
      await collection.dropIndex(name);
      report(`${source} : index ${name} supprimé.`);
    }
  }

  if ((await db.collection(target).countDocuments({})) > 0) {
    throw new MigrationStop(`${target} n'est plus vide.`);
  }
  await collection.rename(target, { dropTarget: true });
  report(`${source} : renommée en ${target}.`);
}

async function cleanFilms(
  db: mongo.Db,
  { collection: { target }, scan }: FilmStep,
  report: Report,
): Promise<void> {
  const collection = db.collection(target);
  const { modifiedCount } = await collection.updateMany(
    { type: null },
    { $set: { type: 'movie' } },
  );
  report(`${target} : type ajouté à ${modifiedCount} film(s).`);

  let deletedCount = 0;
  for (let start = 0; start < scan.untitledIds.length; start += BATCH_SIZE) {
    const ids = scan.untitledIds.slice(start, start + BATCH_SIZE);
    const result = await collection.deleteMany({
      _id: { $in: ids as mongo.ObjectId[] },
      type: 'movie',
      isManual: { $ne: true },
    });
    deletedCount += result.deletedCount;
  }
  if (scan.untitledIds.length > 0) {
    report(`${target} : ${deletedCount} film(s) sans titre supprimé(s).`);
  }

  for (const field of scan.nanFields.keys()) {
    const result = await collection.updateMany(
      { type: 'movie', [field]: NaN },
      { $set: { [field]: null } },
    );
    report(
      `${target} : ${result.modifiedCount} NaN remplacé(s) dans ${field}.`,
    );
  }
}

async function copySmallCollections(
  db: mongo.Db,
  inspections: Map<string, Inspection>,
  report: Report,
): Promise<void> {
  for (const rule of COPY_RULES) {
    const counts = [...inspections.get(rule.source)!.counts.values()];
    if (counts.every((count) => count.found === count.source)) {
      report(`${rule.source} : rien à copier, étape sautée.`);
      continue;
    }
    await copyCollection(db, rule);
    report(`${rule.source} : copiée dans ${rule.target}.`);
  }
  await copyWatchlists(db);
}

async function reportFilms(
  db: mongo.Db,
  steps: FilmStep[],
  backupCounts: { bronze: number; silver: number },
  report: Report,
): Promise<boolean> {
  let isComplete = true;

  for (const { collection, isRenamed, scan } of steps) {
    const { target } = collection;
    const after = await scanFilms(db, target, target);
    const untypedCount = await db
      .collection(target)
      .countDocuments({ type: null });
    const expectedCount = scan.total - scan.untitledIds.length;
    const backupCount = backupCounts[target];
    const difference = backupCount - after.total;
    const nanCount = [...after.nanFields.values()].reduce(
      (total, count) => total + count,
      0,
    );
    const isValid =
      after.total === expectedCount &&
      untypedCount === 0 &&
      nanCount === 0 &&
      after.untitledIds.length === 0 &&
      after.problems.length === 0 &&
      (target === 'silver' || difference === 0);

    isComplete &&= isValid;
    report(
      `${target} : ${after.total} films, ${expectedCount} attendus, ${untypedCount} sans type, ${nanCount} NaN, ${after.untitledIds.length} sans titre, ${after.problems.length} invalide(s) : ${isValid ? 'OK' : 'ÉCART'}`,
    );
    report(
      `${target} : ${backupCount} films dans la sauvegarde, soit ${difference} de différence${isRenamed ? ' (dont les suppressions des lancements précédents)' : ''}.`,
    );
  }

  return isComplete;
}

async function reportCopies(
  db: mongo.Db,
  inspections: Map<string, Inspection>,
  apply: boolean,
  report: Report,
): Promise<boolean> {
  let isComplete = true;

  for (const rule of COPY_RULES) {
    for (const [type, count] of inspections.get(rule.source)!.counts) {
      const total = await db.collection(rule.target).countDocuments({ type });
      const missing = count.source - count.found;
      const different = count.found - count.identical;
      const extra = total - count.found;
      const notes: string[] = [];

      if (missing > 0) {
        isComplete = false;
        notes.push(
          apply ? `ÉCART : ${missing} manquant(s)` : `${missing} à copier`,
        );
      }
      if (different > 0) {
        notes.push(
          `ÉCART : ${different} différent(s), gardé(s) tel(s) quel(s)`,
        );
      }
      if (extra > 0) {
        notes.push(`ÉCART : ${extra} en plus dans la cible`);
      }
      report(
        `${rule.source} -> ${rule.target} (${type}) : ${count.source} source, ${count.identical} identique(s), ${total} dans la cible : ${notes.join(', ') || 'OK'}`,
      );
    }
  }

  const watchlists = inspections.get('watchlists')!.counts.get('movieIds')!;
  const missingLists = watchlists.source - watchlists.found;
  const watchlistNote = apply
    ? `ÉCART : ${missingLists} manquante(s)`
    : `${missingLists} à copier`;
  report(
    `watchlists -> users.movieIds : ${watchlists.source} source, ${watchlists.found} présente(s) : ${missingLists > 0 ? watchlistNote : 'OK'}`,
  );

  return isComplete && missingLists === 0;
}

async function reportIndexes(db: mongo.Db, report: Report): Promise<void> {
  for (const name of ['bronze', 'silver', 'gold']) {
    const indexes = await db.collection(name).listIndexes().toArray();
    for (const index of indexes) {
      const unique = index.unique ? ', unique' : '';
      const partial = index.partialFilterExpression
        ? `, limité à ${JSON.stringify(index.partialFilterExpression)}`
        : '';
      report(`Index ${name}.${index.name}${unique}${partial}`);
    }
  }
}

function toMegabytes(bytes: number): string {
  return (bytes / BYTES_PER_MEGABYTE).toFixed(1);
}

async function reportSize(
  db: mongo.Db,
  moment: string,
  report: Report,
): Promise<void> {
  const { dataSize, indexSize } = await db.stats();
  report(
    `Espace utilisé ${moment} : ${toMegabytes(dataSize + indexSize)} Mo sur ${STORAGE_LIMIT_IN_MEGABYTES} (${toMegabytes(dataSize)} de données, ${toMegabytes(indexSize)} d'index).`,
  );
}

function listProblems(inspections: Map<string, Inspection>): string[] {
  return [...inspections.values()].flatMap((inspection) => inspection.problems);
}

async function runMigration(
  db: mongo.Db,
  {
    apply,
    report,
    createIndexes,
    backupCounts = BACKUP_COUNTS,
  }: MigrationOptions,
): Promise<boolean> {
  report(
    apply
      ? 'Mode écriture : movies_bronze et movies_silver seront renommées.'
      : 'Mode simulation : rien ne sera écrit.',
  );

  await checkNoRunningPipeline(db);
  await reportSize(db, 'avant', report);
  const steps = await prepareFilmSteps(db, backupCounts, report);
  const copiesBefore = await inspectCopies(db, report);
  stopOnProblems(
    [
      ...steps.flatMap((step) => step.scan.problems),
      ...listProblems(copiesBefore),
    ],
    report,
  );

  if (!apply) {
    await reportCopies(db, copiesBefore, apply, report);
    report('Simulation terminée : rien n’a été écrit.');
    return true;
  }

  await checkNoRunningPipeline(db);
  for (const step of steps) {
    if (!step.isRenamed) {
      await renameFilmCollection(db, step.collection, report);
    }
    await cleanFilms(db, step, report);
  }
  await copySmallCollections(db, copiesBefore, report);

  report('Création des index...');
  await createIndexes();

  const areFilmsComplete = await reportFilms(db, steps, backupCounts, report);
  const copiesAfter = await inspectCopies(db, report);
  const areCopiesComplete = await reportCopies(db, copiesAfter, apply, report);
  await reportIndexes(db, report);
  await reportSize(db, 'après', report);
  stopOnProblems(listProblems(copiesAfter), report);

  const isComplete = areFilmsComplete && areCopiesComplete;
  report(
    isComplete
      ? 'Migration terminée.'
      : 'Migration incomplète : vérifiez les écarts avant de relancer le script.',
  );
  return isComplete;
}

export async function migrateCollections(
  db: mongo.Db,
  options: MigrationOptions,
): Promise<boolean> {
  try {
    return await runMigration(db, options);
  } catch (error) {
    if (error instanceof MigrationStop) {
      options.report(`Migration arrêtée : ${error.message}`);
      return false;
    }
    throw error;
  }
}

function describeError(error: unknown): string {
  if (!(error instanceof Error)) {
    return 'erreur inconnue';
  }
  const { code } = error as { code?: unknown };
  return typeof code === 'number' ? `${error.name}, code ${code}` : error.name;
}

function createClient(uri: string): mongo.MongoClient | null {
  try {
    return new mongo.MongoClient(uri);
  } catch {
    return null;
  }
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

  const client = createClient(uri);
  if (!client) {
    report('MONGODB_URI est invalide.');
    process.exitCode = 1;
    return;
  }

  try {
    await client.connect();
    const isSuccessful = await migrateCollections(client.db(), {
      apply,
      report,
      createIndexes: () => {
        validator.connection.setClient(client);
        return createSchemaIndexes();
      },
    });
    process.exitCode = isSuccessful ? 0 : 1;
  } catch (error) {
    report(`Migration interrompue (${describeError(error)}).`);
    process.exitCode = 1;
  } finally {
    await client.close();
  }
}

if (require.main === module) {
  void main();
}
