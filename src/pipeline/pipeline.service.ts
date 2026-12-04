
import {
    ConflictException,
    Injectable,
    InternalServerErrorException,
    Logger,
  } from '@nestjs/common';
  import { InjectModel } from '@nestjs/mongoose';
  import { Model } from 'mongoose';
  
  import { PythonExecutionService } from './python-execution.service';
  import {
    PipelineRun,
    PipelineRunCounts,
    PipelineRunDocument,
    PipelineTrigger,
  } from './schemas/pipeline-run.schema';
  
  @Injectable()
  export class PipelineService {
    private readonly logger = new Logger(PipelineService.name);
  
    private enCours = false;
  
    constructor(
      @InjectModel(PipelineRun.name)
      private readonly pipelineRunModel: Model<PipelineRun>,
      private readonly pythonExecutionService: PythonExecutionService,
    ) {}
  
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
        const donnees: unknown = JSON.parse(
          ligne.slice(prefixe.length),
        );
  
        if (
          typeof donnees !== 'object' ||
          donnees === null ||
          Array.isArray(donnees)
        ) {
          return null;
        }
  
        const compteurs = donnees as Record<string, unknown>;
  
        // Vérifier que les quatre compteurs sont valides
        for (const champ of [
          'fetched',
          'inserted',
          'updated',
          'rejected',
        ]) {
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
  
    // Lancement automatique ou manuel
    async executer(
      trigger: PipelineTrigger,
    ): Promise<PipelineRunDocument> {
  
      if (this.enCours) {
        throw new ConflictException(
          'Un pipeline est déjà en cours.',
        );
      }
  
      this.enCours = true;
  
      const debut = new Date();
      let execution: PipelineRunDocument | null = null;
  
      try {
        // Enregistrer le début dans MongoDB
        execution = await this.pipelineRunModel.create({
          type: 'full',
          startedAt: debut,
          trigger,
          status: 'running',
        });
  
        this.logger.log('Démarrage du pipeline Python');
  
        // Lancer Python
        const resultat =
          await this.pythonExecutionService.executer();
  
        execution.endedAt = new Date();
  
        execution.durationMs =
          execution.endedAt.getTime() - debut.getTime();
  
        execution.exitCode = resultat.exitCode;
  
        // Récupérer les volumes envoyés par Python
        execution.counts = this.extraireCounts(
          resultat.stdout,
        );
  
        if (execution.counts === null) {
          this.logger.warn(
            'Python n’a pas communiqué les volumes du pipeline.',
          );
        }
  
        // Vérifier le résultat de Python
        if (resultat.exitCode === 0 && !resultat.timeout) {
          execution.status = 'succeeded';
  
          this.logger.log(
            'Pipeline terminé avec succès.',
          );
        } else {
          execution.status = 'failed';
  
          const message = resultat.timeout
            ? 'Le pipeline a dépassé le temps maximal.'
            : resultat.stderr.trim() ||
              'Échec du script Python.';
  
          execution.errorMessages = [
            message.slice(0, 500),
          ];
  
          this.logger.error(
            'Échec du pipeline Python.',
          );
        }
  
        // Enregistrer le résultat final
        await execution.save();
  
        return execution;
  
      } catch (erreur) {
        const message =
          erreur instanceof Error
            ? erreur.message
            : 'Erreur inconnue';
  
        this.logger.error(
          `Erreur pendant le pipeline : ${message}`,
        );
  
        if (execution) {
          execution.status = 'failed';
          execution.endedAt = new Date();
  
          execution.durationMs =
            execution.endedAt.getTime() - debut.getTime();
  
          execution.errorMessages = [
            message.slice(0, 500),
          ];
  
          try {
            await execution.save();
          } catch {
            this.logger.error(
              'Impossible d’enregistrer l’échec dans MongoDB.',
            );
          }
        }
  
        throw new InternalServerErrorException(
          'Impossible d’exécuter le pipeline.',
        );
  
      } finally {
        this.enCours = false;
      }
    }
  }
  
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
