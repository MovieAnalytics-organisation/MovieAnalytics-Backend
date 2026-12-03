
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
  