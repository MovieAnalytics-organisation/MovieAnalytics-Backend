
import { PipelineScheduler } from './pipeline.scheduler';
import { PythonExecutionService } from './python-execution.service';

describe('PipelineScheduler', () => {

  const ancienneValeur = process.env.PIPELINE_CRON_ENABLED;

  afterEach(() => {
    // Restaurer la configuration après chaque test
    if (ancienneValeur === undefined) {
      delete process.env.PIPELINE_CRON_ENABLED;
    } else {
      process.env.PIPELINE_CRON_ENABLED = ancienneValeur;
    }
  });

  it('ne doit pas lancer Python si le cron est désactivé', async () => {

    process.env.PIPELINE_CRON_ENABLED = 'false';

    // Simuler le service Python sans lancer de script
    const executer = jest.fn();

    const service = new PipelineScheduler(
      { executer } as unknown as PythonExecutionService,
    );

    await service.executerChaqueNuit();

    expect(executer).not.toHaveBeenCalled();
  });

  it('doit lancer Python si le cron est activé', async () => {

    process.env.PIPELINE_CRON_ENABLED = 'true';

    // Simuler une exécution Python réussie
    const executer = jest.fn().mockResolvedValue({
      exitCode: 0,
      stdout: 'Test réussi',
      stderr: '',
      timeout: false,
    });

    const service = new PipelineScheduler(
      { executer } as unknown as PythonExecutionService,
    );

    await service.executerChaqueNuit();

    expect(executer).toHaveBeenCalledTimes(1);
  });
});
