
import {
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';

import { Cron } from '@nestjs/schedule';
import { PipelineService } from './pipeline.service';

@Injectable()
export class PipelineScheduler {

  // Journalisation vue dans les laboratoires
  private readonly logger = new Logger(
    PipelineScheduler.name,
  );

  // Injection de dépendances NestJS
  constructor(
    private readonly pipelineService: PipelineService,
  ) {}

  // Exécution automatique chaque jour à 3 h 
  @Cron('0 0 3 * * *', {
    name: 'pipeline-quotidien',
    timeZone: 'America/Toronto',
    waitForCompletion: true,
  })
  async executerChaqueNuit(): Promise<void> {

    // Vérifier si la tâche automatique est activée
    if (process.env.PIPELINE_CRON_ENABLED !== 'true') {
      return;
    }

    this.logger.log(
      'Démarrage automatique du pipeline',
    );

    try {

      // Lancer le pipeline avec un déclenchement cron
      const execution = await this.pipelineService.executer('scheduled');

      // Vérifier le résultat enregistré dans MongoDB
      if (execution.status === 'succeeded') {
        this.logger.log(
          'Pipeline automatique terminé avec succès',
        );
      } else {
        this.logger.error(
          'Échec du pipeline automatique',
        );
      }

    } catch (erreur) {

      // Empêcher une deuxième exécution simultanée
      if (erreur instanceof ConflictException) {
        this.logger.warn(
          'Un pipeline est déjà en cours',
        );
        return;
      }

      // Gérer les autres erreurs
      const message =
        erreur instanceof Error
          ? erreur.message
          : 'Erreur inconnue';

      this.logger.error(
        `Erreur du pipeline automatique : ${message}`,
      );
    }
  }
}
