import { Types } from 'mongoose';
import type { ResultatPython } from '../../src/pipeline/python-execution.service';
import type {
  PipelineRunCounts,
  PipelineStatus,
  PipelineTrigger,
} from '../../src/pipeline/schemas/pipeline-run.schema';

interface PipelineRunData {
  type?: string;
  startedAt: Date;
  trigger: PipelineTrigger;
  status: PipelineStatus;
  endedAt?: Date | null;
  errorMessages?: string[];
}

export class FakePipelineRunDocument {
  _id = new Types.ObjectId();
  type = 'full';
  startedAt: Date;
  endedAt: Date | null = null;
  durationMs: number | null = null;
  exitCode: number | null = null;
  trigger: PipelineTrigger;
  status: PipelineStatus;
  counts: PipelineRunCounts | null = null;
  errorMessages: string[] = [];
  saveCount = 0;

  constructor(data: PipelineRunData) {
    Object.assign(this, data);
  }

  get id(): string {
    return this._id.toHexString();
  }

  save(): Promise<this> {
    this.saveCount++;
    return Promise.resolve(this);
  }

  toPlain() {
    return {
      _id: this._id,
      type: this.type,
      startedAt: this.startedAt,
      endedAt: this.endedAt,
      durationMs: this.durationMs,
      exitCode: this.exitCode,
      trigger: this.trigger,
      status: this.status,
      counts: this.counts,
      errorMessages: this.errorMessages,
    };
  }
}

function queryOf<T>(results: FakePipelineRunDocument[], toLean: () => T) {
  const query = {
    sort: () => query,
    skip: () => query,
    limit: () => query,
    lean: () => Promise.resolve(toLean()),
    exec: () => Promise.resolve(results),
  };
  return query;
}

export class InMemoryPipelineRunModel {
  readonly runs: FakePipelineRunDocument[] = [];

  seed(data: PipelineRunData): FakePipelineRunDocument {
    const run = new FakePipelineRunDocument(data);
    this.runs.push(run);
    return run;
  }

  create(data: PipelineRunData): Promise<FakePipelineRunDocument> {
    return Promise.resolve(this.seed(data));
  }

  find(filter: { status?: PipelineStatus } = {}) {
    const results = this.runs.filter(
      (run) => !filter.status || run.status === filter.status,
    );
    return queryOf(results, () => results.map((run) => run.toPlain()));
  }

  findById(id: string) {
    const run = this.runs.find((candidate) => candidate.id === id);
    return queryOf(run ? [run] : [], () => (run ? run.toPlain() : null));
  }

  findOne() {
    const run = this.runs.at(-1);
    return queryOf(run ? [run] : [], () => (run ? run.toPlain() : null));
  }

  countDocuments(filter: { status?: PipelineStatus } = {}): Promise<number> {
    return Promise.resolve(
      this.runs.filter((run) => !filter.status || run.status === filter.status)
        .length,
    );
  }

  aggregate(): Promise<unknown[]> {
    return Promise.resolve([]);
  }
}

interface PendingExecution {
  resolve: (result: ResultatPython) => void;
  reject: (error: Error) => void;
}

export class ControllablePythonExecution {
  calls = 0;
  private readonly pending: PendingExecution[] = [];

  executer(): Promise<ResultatPython> {
    this.calls++;
    return new Promise<ResultatPython>((resolve, reject) => {
      this.pending.push({ resolve, reject });
    });
  }

  finish(result: Partial<ResultatPython>): void {
    this.nextPending().resolve({
      exitCode: 0,
      stdout: '',
      stderr: '',
      timeout: false,
      ...result,
    });
  }

  crash(error: Error): void {
    this.nextPending().reject(error);
  }

  private nextPending(): PendingExecution {
    const next = this.pending.shift();
    if (!next) {
      throw new Error('Aucune exécution Python en attente.');
    }
    return next;
  }
}

export async function waitUntil(condition: () => boolean): Promise<void> {
  const deadline = Date.now() + 2000;
  while (!condition()) {
    if (Date.now() > deadline) {
      throw new Error('La condition attendue ne s’est pas réalisée à temps.');
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}
