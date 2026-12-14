import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { PipelineRunStartedDto } from './dto/pipeline-run-started.dto';
import { QueryPipelineRunsDto } from './dto/query-pipeline-runs.dto';
import {
  PythonExecutionService,
  ResultatPython,
} from './python-execution.service';
import {
  PipelineRun,
  PipelineRunCounts,
  PipelineRunDocument,
  PipelineTrigger,
} from './schemas/pipeline-run.schema';

const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

export const PIPELINE_ALREADY_RUNNING_MESSAGE =
  'Une exécution du pipeline est déjà en cours.';
export const INTERRUPTED_RUN_MESSAGE =
  'Interrompue par un redémarrage du serveur.';
export const TIMEOUT_MESSAGE =
  'Le pipeline a dépassé le temps maximal et a été arrêté.';
export const START_FAILURE_MESSAGE = "Le script Python n'a pas pu être lancé.";
export const UNEXPECTED_FAILURE_MESSAGE =
  'Erreur inattendue pendant le pipeline.';

export interface StartedPipelineRun {
  run: PipelineRunDocument;
  completion: Promise<PipelineRunDocument>;
}

@Injectable()
export class PipelineService implements OnApplicationBootstrap {
  private readonly logger = new Logger(PipelineService.name);

  private isRunning = false;

  constructor(
    @InjectModel(PipelineRun.name)
    private readonly pipelineRunModel: Model<PipelineRun>,
    private readonly pythonExecutionService: PythonExecutionService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      const interruptedRuns = await this.pipelineRunModel
        .find({ status: 'running' })
        .exec();

      for (const run of interruptedRuns) {
        run.status = 'failed';
        run.endedAt = new Date();
        run.durationMs = run.endedAt.getTime() - run.startedAt.getTime();
        run.errorMessages = [INTERRUPTED_RUN_MESSAGE];
        await run.save();
      }

      if (interruptedRuns.length > 0) {
        this.logger.warn(
          `${interruptedRuns.length} exécution(s) restée(s) en cours marquée(s) comme échouée(s) au démarrage.`,
        );
      }
    } catch (error) {
      this.logger.error(
        'Impossible de corriger les exécutions restées en cours au démarrage.',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  // Lire les volumes réellement communiqués par Python
  private extraireCounts(stdout: string): PipelineRunCounts | null {
    const prefixe = 'PIPELINE_COUNTS=';

    // Chercher la dernière ligne contenant les compteurs
    const ligne = stdout
      .split(/\r?\n/)
      .reverse()
      .find((element) => element.startsWith(prefixe));

    if (!ligne) {
      return null;
    }

    try {
      const donnees: unknown = JSON.parse(ligne.slice(prefixe.length));

      if (
        typeof donnees !== 'object' ||
        donnees === null ||
        Array.isArray(donnees)
      ) {
        return null;
      }

      const compteurs = donnees as Record<string, unknown>;

      // Vérifier que les quatre compteurs sont valides
      for (const champ of ['fetched', 'inserted', 'updated', 'rejected']) {
        const valeur = compteurs[champ];

        if (
          typeof valeur !== 'number' ||
          !Number.isSafeInteger(valeur) ||
          valeur < 0
        ) {
          return null;
        }
      }

      return {
        fetched: compteurs.fetched as number,
        inserted: compteurs.inserted as number,
        updated: compteurs.updated as number,
        rejected: compteurs.rejected as number,
      };
    } catch {
      return null;
    }
  }

  async startRun(trigger: PipelineTrigger, mode: string = 'full'): Promise<StartedPipelineRun> {
    if (this.isRunning) {
      throw new ConflictException(PIPELINE_ALREADY_RUNNING_MESSAGE);
    }

    this.isRunning = true;
    let started = false;

    try {
      const run = await this.pipelineRunModel.create({
        type: mode,
        startedAt: new Date(),
        trigger,
        status: 'running',
      });

      const completion = this.completeRun(run);
      started = true;

      return { run, completion };
    } finally {
      if (!started) {
        this.isRunning = false;
      }
    }
  }

  async startManualRun(mode: string = 'full'): Promise<PipelineRunStartedDto> {
    const { run } = await this.startRun('manual', mode);

    return {
      id: run.id,
      type: run.type,
      trigger: run.trigger,
      status: run.status,
      startedAt: run.startedAt,
    };
  }

  async executer(trigger: PipelineTrigger): Promise<PipelineRunDocument> {
    const { completion } = await this.startRun(trigger);
    return completion;
  }

  private async completeRun(
    run: PipelineRunDocument,
  ): Promise<PipelineRunDocument> {
    try {
      await this.runPythonScript(run);
      run.endedAt = new Date();
      run.durationMs = run.endedAt.getTime() - run.startedAt.getTime();
      await this.saveFinishedRun(run);
      return run;
    } finally {
      this.isRunning = false;
    }
  }

  private async runPythonScript(run: PipelineRunDocument): Promise<void> {
    try {
      this.logger.log(`Démarrage du pipeline (déclencheur : ${run.trigger}).`);

      const result = await this.pythonExecutionService.executer(run.type, run.id);

      run.exitCode = result.exitCode;
      run.counts = this.extraireCounts(result.stdout);

      if (run.counts === null) {
        this.logger.warn('Python n’a pas communiqué les volumes du pipeline.');
      }

      if (result.exitCode === 0 && !result.timeout) {
        run.status = 'succeeded';
        this.logger.log('Pipeline terminé avec succès.');
        return;
      }

      run.status = 'failed';
      run.errorMessages = [this.describeFailure(result)];
      this.logger.error(
        `Échec du pipeline : code de sortie ${result.exitCode}, délai dépassé : ${result.timeout ? 'oui' : 'non'}.`,
        result.stderr,
      );
    } catch (error) {
      run.status = 'failed';
      run.errorMessages = [UNEXPECTED_FAILURE_MESSAGE];
      this.logger.error(
        UNEXPECTED_FAILURE_MESSAGE,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  private describeFailure(result: ResultatPython): string {
    if (result.timeout) {
      return TIMEOUT_MESSAGE;
    }

    if (result.exitCode === null || result.exitCode < 0) {
      return START_FAILURE_MESSAGE;
    }

    return `Le script Python s'est terminé avec le code ${result.exitCode}.`;
  }

  private async saveFinishedRun(run: PipelineRunDocument): Promise<void> {
    try {
      await run.save();
    } catch (error) {
      this.logger.error(
        'Impossible d’enregistrer la fin de l’exécution dans MongoDB.',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  async findRuns(query: QueryPipelineRunsDto) {
    const { page, limit, status, trigger } = query;
    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;
    if (trigger) filter.trigger = trigger;

    const [runs, total] = await Promise.all([
      this.pipelineRunModel
        .find(filter)
        .sort({ startedAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.pipelineRunModel.countDocuments(filter),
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

    const run = await this.pipelineRunModel.findById(id).lean();
    if (!run) {
      throw new NotFoundException(`Aucune exécution avec l'identifiant ${id}.`);
    }

    return this.toResponse(run);
  }

  async getAdminStats() {
    const [totalRuns, successRuns, failedRuns, lastRun, durations] =
      await Promise.all([
        this.pipelineRunModel.countDocuments(),
        this.pipelineRunModel.countDocuments({ status: 'succeeded' }),
        this.pipelineRunModel.countDocuments({ status: 'failed' }),
        this.pipelineRunModel.findOne().sort({ startedAt: -1 }).lean(),
        this.pipelineRunModel.aggregate<{ averageDurationMs: number }>([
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
