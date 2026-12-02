import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { QueryPipelineRunsDto } from './dto/query-pipeline-runs.dto';
import { PipelineRun } from './schemas/pipeline-run.schema';

const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

@Injectable()
export class PipelineService {
  constructor(
    @InjectModel(PipelineRun.name)
    private readonly runModel: Model<PipelineRun>,
  ) {}

  async findRuns(query: QueryPipelineRunsDto) {
    const { page, limit, status, trigger } = query;
    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;
    if (trigger) filter.trigger = trigger;

    const [runs, total] = await Promise.all([
      this.runModel
        .find(filter)
        .sort({ startedAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.runModel.countDocuments(filter),
    ]);

    return {
      data: runs.map((run) => this.toResponse(run)),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findRun(id: string) {
    if (!OBJECT_ID_PATTERN.test(id)) {
      throw new BadRequestException("L'identifiant d'exécution est invalide.");
    }

    const run = await this.runModel.findById(id).lean();
    if (!run) {
      throw new NotFoundException(`Aucune exécution avec l'identifiant ${id}.`);
    }

    return this.toResponse(run);
  }

  async getAdminStats() {
    const [totalRuns, successRuns, failedRuns, lastRun, durations] =
      await Promise.all([
        this.runModel.countDocuments(),
        this.runModel.countDocuments({ status: 'success' }),
        this.runModel.countDocuments({ status: 'failed' }),
        this.runModel.findOne().sort({ startedAt: -1 }).lean(),
        this.runModel.aggregate<{ averageDurationMs: number }>([
          { $match: { endedAt: { $ne: null } } },
          {
            $group: {
              _id: null,
              averageDurationMs: {
                $avg: { $subtract: ['$endedAt', '$startedAt'] },
              },
            },
          },
        ]),
      ]);

    const finishedRuns = successRuns + failedRuns;

    return {
      totalRuns,
      successRuns,
      failedRuns,
      successRate: finishedRuns > 0 ? successRuns / finishedRuns : null,
      averageDurationMs: durations[0]?.averageDurationMs ?? null,
      lastRun: lastRun ? this.toResponse(lastRun) : null,
    };
  }

  private toResponse(run: Record<string, any>) {
    const { _id, ...rest } = run;
    const durationMs = run.endedAt
      ? new Date(run.endedAt).getTime() - new Date(run.startedAt).getTime()
      : null;
    return { id: String(_id), ...rest, durationMs };
  }
}
