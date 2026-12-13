import { mongo, Types } from 'mongoose';
import { isDeepStrictEqual } from 'node:util';

type StoredDocument = mongo.Document;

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
    return isSameValue(document[field], expected);
  });
}

class InMemoryCollection {
  constructor(
    private readonly name: string,
    private readonly documents: StoredDocument[],
    private readonly writes: string[],
  ) {}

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
    this.writes.push(this.name);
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
    this.writes.push(this.name);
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

  constructor(readonly collections: Record<string, StoredDocument[]>) {}

  collection(name: string) {
    this.collections[name] ??= [];
    return new InMemoryCollection(name, this.collections[name], this.writes);
  }

  stats() {
    return Promise.resolve({ dataSize: 0, indexSize: 0 });
  }

  asDb(): mongo.Db {
    return this as unknown as mongo.Db;
  }
}
