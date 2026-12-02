
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';

import { PythonExecutionService } from './python-execution.service';

@Injectable()
export class PipelineScheduler {

  private readonly logger = new Logger(
    PipelineScheduler.name,
  );

  // Injection de dépendances vue en classe
  constructor(
    private readonly pythonExecutionService: PythonExecutionService,
  ) {}

  // Exécution automatique chaque jour à 3 h (Montréal)
  @Cron('0 0 3 * * *', {
    timeZone: 'America/Toronto',
    waitForCompletion: true,
  })
  async executerChaqueNuit(): Promise<void> {

    // Vérifier la configuration dans .env
    if (process.env.PIPELINE_CRON_ENABLED !== 'true') {
      return;
    }

    this.logger.log(
      'Démarrage automatique du pipeline Python',
    );

    try {
      const resultat =
        await this.pythonExecutionService.executer();

      // Vérifier les erreurs de Python
      if (resultat.timeout || resultat.exitCode !== 0) {
        this.logger.error(
          `Échec du pipeline : code ${resultat.exitCode}`,
        );
        return;
      }

      this.logger.log(
        'Pipeline terminé avec succès',
      );

    } catch (erreur) {
      const message =
        erreur instanceof Error
          ? erreur.message
          : 'Erreur inconnue';

      this.logger.error(
        `Erreur du pipeline : ${message}`,
      );
    }
  }
}
