import { mongo, Types } from 'mongoose';
import { isDeepStrictEqual } from 'node:util';

type StoredDocument = mongo.Document;

interface StoredIndex {
  name: string;
  options: StoredDocument;
}

interface ReplaceOperation {
  replaceOne: {
    filter: StoredDocument;
    replacement: StoredDocument;
    upsert: boolean;
  };
}

function isSameValue(left: unknown, right: unknown): boolean {
  return left instanceof Types.ObjectId
    ? left.equals(right as Types.ObjectId)
    : isDeepStrictEqual(left ?? null, right ?? null);
}

function matches(document: StoredDocument, filter: StoredDocument): boolean {
  return Object.entries(filter).every(([field, expected]) => {
    if (field === '$or') {
      return expected.some((choice: StoredDocument) =>
        matches(document, choice),
      );
    }
    if (expected?.$in) {
      return expected.$in.some((value: unknown) =>
        isSameValue(document[field], value),
      );
    }
    if (expected && '$ne' in Object(expected)) {
      return !isSameValue(document[field], expected.$ne);
    }
    return isSameValue(document[field], expected);
  });
}

class InMemoryCollection {
  constructor(
    private readonly name: string,
    private readonly database: InMemoryDatabase,
  ) {}

  private get documents(): StoredDocument[] {
    return this.database.collections[this.name] ?? [];
  }

  private get indexes(): StoredIndex[] {
    return (this.database.indexes[this.name] ??= []);
  }

  private recordWrite(operation: string): void {
    this.database.collections[this.name] ??= [];
    this.database.writes.push(`${this.name}.${operation}`);
  }

  rename(newName: string, options: { dropTarget: boolean }) {
    const { collections, indexes } = this.database;
    if (collections[newName] && !options.dropTarget) {
      throw new Error('target namespace exists');
    }
    this.recordWrite('rename');
    collections[newName] = collections[this.name];
    indexes[newName] = indexes[this.name] ?? [];
    delete collections[this.name];
    delete indexes[this.name];
    return Promise.resolve();
  }

  listIndexes() {
    const listed = [
      { name: '_id_' },
      ...this.indexes.map(({ name, options }) => ({ name, ...options })),
    ];
    return { toArray: () => Promise.resolve(listed) };
  }

  dropIndex(name: string) {
    this.recordWrite('dropIndex');
    this.database.indexes[this.name] = this.indexes.filter(
      (index) => index.name !== name,
    );
    return Promise.resolve();
  }

  createIndex(keys: StoredDocument, options: StoredDocument) {
    const name = Object.entries(keys).flat().join('_');
    const existing = this.indexes.find((index) => index.name === name);
    if (existing && !isDeepStrictEqual(existing.options, options)) {
      throw new Error(`IndexKeySpecsConflict ${this.name}.${name}`);
    }
    if (!existing) {
      this.recordWrite('createIndex');
      this.indexes.push({ name, options });
    }
    return Promise.resolve(name);
  }

  updateMany(filter: StoredDocument, update: { $set: StoredDocument }) {
    const found = this.documents.filter((document) =>
      matches(document, filter),
    );
    if (found.length > 0) {
      this.recordWrite('updateMany');
    }
    for (const document of found) {
      Object.assign(document, update.$set);
    }
    return Promise.resolve({ modifiedCount: found.length });
  }

  deleteMany(filter: StoredDocument) {
    const kept = this.documents.filter(
      (document) => !matches(document, filter),
    );
    const deletedCount = this.documents.length - kept.length;
    this.recordWrite('deleteMany');
    this.database.collections[this.name] = kept;
    return Promise.resolve({ deletedCount });
  }

  find(filter: StoredDocument) {
    const found = this.documents
      .filter((document) => matches(document, filter))
      .map((document) => ({ ...document }));
    return {
      toArray: () => Promise.resolve(found),
      [Symbol.asyncIterator]: async function* () {
        yield* found;
      },
    };
  }

  async findOne(filter: StoredDocument) {
    return (await this.find(filter).toArray())[0] ?? null;
  }

  async countDocuments(filter: StoredDocument) {
    return (await this.find(filter).toArray()).length;
  }

  bulkWrite(operations: ReplaceOperation[]) {
    this.recordWrite('bulkWrite');
    for (const { replaceOne } of operations) {
      const index = this.documents.findIndex((document) =>
        matches(document, replaceOne.filter),
      );
      const _id =
        this.documents[index]?._id ??
        replaceOne.filter._id ??
        new Types.ObjectId();
      const replacement = { _id, ...replaceOne.replacement };

      if (index >= 0) {
        this.documents[index] = replacement;
      } else if (
        this.documents.some((document) => isSameValue(document._id, _id))
      ) {
        throw new Error('E11000 duplicate key error');
      } else {
        this.documents.push(replacement);
      }
    }
    return Promise.resolve();
  }

  updateOne(
    filter: StoredDocument,
    update: { $addToSet: { movieIds: { $each: number[] } } },
  ) {
    this.recordWrite('updateOne');
    const document = this.documents.find((candidate) =>
      matches(candidate, filter),
    );
    if (document) {
      document.movieIds = [
        ...new Set([
          ...(document.movieIds ?? []),
          ...update.$addToSet.movieIds.$each,
        ]),
      ];
    }
    return Promise.resolve();
  }
}

export class InMemoryDatabase {
  readonly writes: string[] = [];
  readonly indexes: Record<string, StoredIndex[]> = {};

  constructor(readonly collections: Record<string, StoredDocument[]>) {}

  collection(name: string) {
    return new InMemoryCollection(name, this);
  }

  stats() {
    return Promise.resolve({ dataSize: 0, indexSize: 0 });
  }

  asDb(): mongo.Db {
    return this as unknown as mongo.Db;
  }
}
