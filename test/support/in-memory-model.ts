import { Mongoose, Schema } from 'mongoose';

export type StoredDocument = Record<string, unknown>;
type Filter = Record<string, unknown>;
type SortOrder = Record<string, 1 | -1>;

function toWords(value: unknown): string[] {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 0);
}

function compareValues(left: unknown, right: unknown): number {
  const leftIsMissing = left === null || left === undefined;
  const rightIsMissing = right === null || right === undefined;

  if (leftIsMissing || rightIsMissing) {
    return Number(rightIsMissing) - Number(leftIsMissing);
  }

  const first = left as string | number | Date;
  const second = right as string | number | Date;
  return first < second ? -1 : first > second ? 1 : 0;
}

function matchesOperators(value: unknown, operators: Filter): boolean {
  return Object.entries(operators).every(([operator, expected]) => {
    if (operator !== '$gte') {
      throw new Error(`Opérateur non géré par le faux modèle : ${operator}`);
    }
    return (
      value !== null &&
      value !== undefined &&
      compareValues(value, expected) >= 0
    );
  });
}

function matchesField(
  document: StoredDocument,
  field: string,
  expected: unknown,
): boolean {
  if (field === '$text') {
    const searchedWords = toWords((expected as { $search: string }).$search);
    const titleWords = toWords(document.title);
    return searchedWords.some((word) => titleWords.includes(word));
  }

  const value = document[field];

  if (expected === null) {
    return value === null || value === undefined;
  }
  if (typeof expected === 'object') {
    return matchesOperators(value, expected as Filter);
  }
  return Array.isArray(value) ? value.includes(expected) : value === expected;
}

function project(document: StoredDocument, projection: string): StoredDocument {
  if (projection.startsWith('-')) {
    const excludedFields = projection.split(' ').map((field) => field.slice(1));
    return Object.fromEntries(
      Object.entries(document).filter(
        ([field]) => !excludedFields.includes(field),
      ),
    );
  }
  return { _id: document._id, [projection]: document[projection] };
}

class InMemoryQuery<Result> {
  private sortOrder: SortOrder = {};
  private skipped = 0;
  private maximum = Infinity;
  private projection: string | null = null;

  constructor(
    private readonly documents: StoredDocument[],
    private readonly toResult: (documents: StoredDocument[]) => Result,
  ) {}

  sort(order: SortOrder): this {
    this.sortOrder = order;
    return this;
  }

  skip(count: number): this {
    this.skipped = count;
    return this;
  }

  limit(count: number): this {
    this.maximum = count;
    return this;
  }

  select(projection: string): this {
    this.projection = projection;
    return this;
  }

  lean(): Promise<Result> {
    const { projection } = this;
    const selected = this.documents
      .toSorted((left, right) => this.compareDocuments(left, right))
      .slice(this.skipped, this.skipped + this.maximum)
      .map((document) =>
        projection ? project(document, projection) : { ...document },
      );
    return Promise.resolve(this.toResult(selected));
  }

  private compareDocuments(
    left: StoredDocument,
    right: StoredDocument,
  ): number {
    for (const [field, direction] of Object.entries(this.sortOrder)) {
      const comparison = compareValues(left[field], right[field]);
      if (comparison !== 0) {
        return comparison * direction;
      }
    }
    return 0;
  }
}

export class InMemoryModel {
  private readonly documentModel;

  constructor(
    schema: Schema,
    readonly documents: StoredDocument[] = [],
    discriminator?: { baseSchema: Schema; type: string },
  ) {
    const mongoose = new Mongoose();
    mongoose.set('autoCreate', false);
    mongoose.set('autoIndex', false);
    this.documentModel = discriminator
      ? mongoose
          .model('InMemoryBase', discriminator.baseSchema)
          .discriminator('InMemory', schema, discriminator.type)
      : mongoose.model('InMemory', schema);
  }

  find(filter: Filter = {}) {
    return new InMemoryQuery(this.filterBy(filter), (documents) => documents);
  }

  findOne(filter: Filter = {}) {
    return new InMemoryQuery(
      this.filterBy(filter),
      (documents) => documents[0] ?? null,
    );
  }

  findOneAndUpdate(filter: Filter, update: { $set: StoredDocument }) {
    for (const document of this.filterBy(filter).slice(0, 1)) {
      Object.assign(document, update.$set);
    }
    return this.findOne(filter);
  }

  countDocuments(filter: Filter = {}): Promise<number> {
    return Promise.resolve(this.filterBy(filter).length);
  }

  async create(data: StoredDocument) {
    const created = new this.documentModel(data);
    await created.validate();

    const stored = created.toObject() as StoredDocument;
    if (this.filterBy({ _id: stored._id }).length > 0) {
      throw Object.assign(new Error('E11000 duplicate key error'), {
        code: 11000,
      });
    }

    this.documents.push(stored);
    return created;
  }

  deleteOne(filter: Filter): Promise<{ deletedCount: number }> {
    const index = this.documents.findIndex((document) =>
      this.matches(document, filter),
    );
    if (index === -1) {
      return Promise.resolve({ deletedCount: 0 });
    }
    this.documents.splice(index, 1);
    return Promise.resolve({ deletedCount: 1 });
  }

  private filterBy(filter: Filter): StoredDocument[] {
    return this.documents.filter((document) => this.matches(document, filter));
  }

  private matches(document: StoredDocument, filter: Filter): boolean {
    return Object.entries(filter).every(([field, expected]) =>
      matchesField(document, field, expected),
    );
  }
}
