
import { ConflictException } from '@nestjs/common';
import { PipelineScheduler } from './pipeline.scheduler';
import { PipelineService } from './pipeline.service';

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

  it('ne doit pas lancer le pipeline si le cron est désactivé', async () => {
    process.env.PIPELINE_CRON_ENABLED = 'false';

    const executer = jest.fn();

    const service = new PipelineScheduler(
      { executer } as unknown as PipelineService,
    );

    await service.executerChaqueNuit();

    expect(executer).not.toHaveBeenCalled();
  });

  it('doit lancer le pipeline si le cron est activé', async () => {
    process.env.PIPELINE_CRON_ENABLED = 'true';

    const executer = jest.fn().mockResolvedValue({
      status: 'succeeded',
    });

    const service = new PipelineScheduler(
      { executer } as unknown as PipelineService,
    );

    await service.executerChaqueNuit();

    // Nouvelle valeur demandée par l'issue #44
    expect(executer).toHaveBeenCalledWith('scheduled');
    expect(executer).toHaveBeenCalledTimes(1);
  });

  it('doit gérer un conflit entre deux exécutions', async () => {
    process.env.PIPELINE_CRON_ENABLED = 'true';

    const executer = jest.fn().mockRejectedValue(
      new ConflictException('Un pipeline est déjà en cours.'),
    );

    const service = new PipelineScheduler(
      { executer } as unknown as PipelineService,
    );

    await expect(
      service.executerChaqueNuit(),
    ).resolves.toBeUndefined();

    expect(executer).toHaveBeenCalledWith('scheduled');
  });

  it('doit gérer un échec du pipeline', async () => {
    process.env.PIPELINE_CRON_ENABLED = 'true';

    const executer = jest.fn().mockResolvedValue({
      status: 'failed',
    });

    const service = new PipelineScheduler(
      { executer } as unknown as PipelineService,
    );

    await expect(
      service.executerChaqueNuit(),
    ).resolves.toBeUndefined();

    expect(executer).toHaveBeenCalledWith('scheduled');
  });
});
