import { Injectable, Logger } from '@nestjs/common';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

// Résultat retourné par le script Python
export type ResultatPython = {
  exitCode: number | null;
  stdout: string;
  stderr: string;
  timeout: boolean;
};

@Injectable()
export class PythonExecutionService {

  private readonly logger = new Logger(
    PythonExecutionService.name
  );

  // Lancer le pipeline Python
  executer(mode: string = 'full', runId: string = ''): Promise<ResultatPython> {

    // Interpréteur Python
    const python = process.env.PYTHON_BIN || 'python3';

    // Script principal du pipeline de données
    const fichier =
      process.env.PIPELINE_SCRIPT || 'pipeline/run.py';

    const chemin = resolve(process.cwd(), fichier);

    // Temps maximal : 2 heures par défaut
    let timeoutMs = Number(
      process.env.PIPELINE_TIMEOUT_MS || 7200000
    );

    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
      timeoutMs = 7200000;
    }

    this.logger.log('Démarrage du pipeline Python');

    return new Promise<ResultatPython>((terminer) => {

      const environnement = Object.assign({}, process.env);

      environnement.PIPELINE_MODE = mode;
      environnement.PIPELINE_RUN_ID = runId;
      environnement.PYTHONIOENCODING = 'utf-8';

      const processus = spawn(python, [chemin], {
        cwd: process.cwd(),
        env: environnement,
        shell: false,
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      let stdout = '';
      let stderr = '';
      let timeout = false;

      // Arrêter le script si le délai est dépassé
      const minuteur = setTimeout(() => {
        timeout = true;

        this.logger.error(
          'Le pipeline a dépassé le temps maximal.'
        );

        processus.kill('SIGKILL');
      }, timeoutMs);

      // Récupérer les messages de Python
      processus.stdout?.on('data', (donnees: Buffer) => {
        stdout = (
          stdout + donnees.toString()
        ).slice(-10000);
      });

      // Récupérer les erreurs de Python
      processus.stderr?.on('data', (donnees: Buffer) => {
        stderr = (
          stderr + donnees.toString()
        ).slice(-10000);
      });

      // Erreur si Python ne peut pas démarrer
      processus.on('error', (erreur: Error) => {
        stderr = erreur.message;

        this.logger.error(
          'Impossible de démarrer Python.'
        );
      });

      // Quand le script Python est terminé
      processus.on('close', (code: number | null) => {

        clearTimeout(minuteur);

        if (code === 0 && !timeout) {
          this.logger.log(
            'Pipeline Python terminé avec succès.'
          );
        } else {
          this.logger.error(
            'Échec du pipeline Python.'
          );
        }

        // Retourner les informations d'exécution
        terminer({
          exitCode: code,
          stdout: stdout,
          stderr: stderr,
          timeout: timeout,
        });
      });
    });
  }
}
