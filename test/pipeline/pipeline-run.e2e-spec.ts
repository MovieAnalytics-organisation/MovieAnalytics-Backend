import { Logger } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import request from 'supertest';
import { AdminModule } from '../../src/admin/admin.module';
import { PipelineModule } from '../../src/pipeline/pipeline.module';
import { PipelineScheduler } from '../../src/pipeline/pipeline.scheduler';
import {
  INTERRUPTED_RUN_MESSAGE,
  PIPELINE_ALREADY_RUNNING_MESSAGE,
  START_FAILURE_MESSAGE,
  TIMEOUT_MESSAGE,
  UNEXPECTED_FAILURE_MESSAGE,
} from '../../src/pipeline/pipeline.service';
import { PythonExecutionService } from '../../src/pipeline/python-execution.service';
import { PipelineRun } from '../../src/pipeline/schemas/pipeline-run.schema';
import {
  createSecurityTestApp,
  SecurityTestApp,
} from '../security/security-test-app';
import {
  ControllablePythonExecution,
  InMemoryPipelineRunModel,
  waitUntil,
} from './pipeline-test-doubles';

const RUN_ROUTE = '/api/v1/admin/pipeline/run';

const PYTHON_TRACEBACK = [
  'Traceback (most recent call last):',
  '  File "C:\\Users\\equipe\\BookMyMovie\\src\\pipeline\\bronze.py", line 10, in <module>',
  "KeyError: 'total_pages'",
].join('\n');

describe('Pipeline : verrou, lancement manuel et tâche périodique (#48)', () => {
  let testApp: SecurityTestApp;
  let runModel: InMemoryPipelineRunModel;
  let python: ControllablePythonExecution;
  let adminToken: string;
  let userToken: string;

  async function createPipelineApp(
    model: InMemoryPipelineRunModel,
  ): Promise<void> {
    runModel = model;
    python = new ControllablePythonExecution();
    testApp = await createSecurityTestApp(
      [PipelineModule, AdminModule],
      [
        { provider: getModelToken(PipelineRun.name), useValue: runModel },
        { provider: PythonExecutionService, useValue: python },
      ],
    );
    const admin = await testApp.userModel.addUser('admin@exemple.com', 'admin');
    const user = await testApp.userModel.addUser('user@exemple.com', 'user');
    adminToken = testApp.signToken({ sub: admin.id, role: 'admin' });
    userToken = testApp.signToken({ sub: user.id, role: 'user' });
  }

  const server = () => testApp.app.getHttpServer();
  const startAsAdmin = () =>
    request(server())
      .post(RUN_ROUTE)
      .set('Authorization', `Bearer ${adminToken}`);

  afterEach(async () => {
    jest.restoreAllMocks();
    await testApp.app.close();
  });

  describe('Route POST /admin/pipeline/run', () => {
    beforeEach(async () => {
      await createPipelineApp(new InMemoryPipelineRunModel());
    });

    it('répond 401 sans jeton', async () => {
      const response = await request(server()).post(RUN_ROUTE);

      expect(response.status).toBe(401);
      expect(response.headers['www-authenticate']).toBe('Bearer');
      expect(runModel.runs).toHaveLength(0);
    });

    it('répond 403 à un utilisateur avec le rôle user', async () => {
      const response = await request(server())
        .post(RUN_ROUTE)
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(403);
      expect(response.body.detail).toBe('Accès refusé.');
      expect(runModel.runs).toHaveLength(0);
      expect(python.calls).toBe(0);
    });

    it('répond 202 à un admin avec l’exécution créée, sans attendre la fin du traitement', async () => {
      const response = await startAsAdmin();

      expect(response.status).toBe(202);
      expect(response.body).toEqual({
        id: runModel.runs[0].id,
        type: 'full',
        trigger: 'manual',
        status: 'running',
        startedAt: expect.any(String),
      });
      expect(runModel.runs).toHaveLength(1);
      expect(python.calls).toBe(1);
    });

    it('répond 409 en Problem Details pendant qu’une exécution tourne, sans créer de document', async () => {
      await startAsAdmin();

      const response = await startAsAdmin();

      expect(response.status).toBe(409);
      expect(response.headers['content-type']).toMatch(
        /application\/problem\+json/,
      );
      expect(response.body).toEqual({
        type: 'about:blank',
        title: "Conflit avec l'état actuel",
        status: 409,
        detail: PIPELINE_ALREADY_RUNNING_MESSAGE,
        instance: RUN_ROUTE,
      });
      expect(runModel.runs).toHaveLength(1);
      expect(python.calls).toBe(1);
    });

    it('ne laisse passer qu’une seule de deux demandes simultanées', async () => {
      const responses = await Promise.all([startAsAdmin(), startAsAdmin()]);

      expect(responses.map((response) => response.status).sort()).toEqual([
        202, 409,
      ]);
      expect(runModel.runs).toHaveLength(1);
    });

    it('libère le verrou après un succès et enregistre volumes et durée', async () => {
      await startAsAdmin();
      python.finish({
        exitCode: 0,
        stdout:
          'PIPELINE_COUNTS={"fetched":3,"inserted":2,"updated":1,"rejected":0}\n',
      });
      await waitUntil(() => runModel.runs[0].status !== 'running');

      const [run] = runModel.runs;
      expect(run.status).toBe('succeeded');
      expect(run.exitCode).toBe(0);
      expect(run.counts).toEqual({
        fetched: 3,
        inserted: 2,
        updated: 1,
        rejected: 0,
      });
      expect(run.endedAt).toBeInstanceOf(Date);
      expect(run.durationMs).toEqual(expect.any(Number));
      expect(run.errorMessages).toEqual([]);

      const nextResponse = await startAsAdmin();
      expect(nextResponse.status).toBe(202);
    });

    it.each([
      [
        'un échec du script (code 1)',
        { exitCode: 1, stderr: PYTHON_TRACEBACK },
        "Le script Python s'est terminé avec le code 1.",
      ],
      [
        'un dépassement du temps maximal',
        { exitCode: null, timeout: true, stderr: PYTHON_TRACEBACK },
        TIMEOUT_MESSAGE,
      ],
      [
        'un interpréteur Python introuvable',
        { exitCode: -4058, stderr: 'spawn python3 ENOENT' },
        START_FAILURE_MESSAGE,
      ],
    ])(
      'libère le verrou après %s et garde un message court sans pile ni chemin',
      async (_case, outcome, expectedMessage) => {
        const errorSpy = jest.spyOn(Logger.prototype, 'error');
        const started = await startAsAdmin();
        python.finish(outcome);
        await waitUntil(() => runModel.runs[0].status !== 'running');

        const [run] = runModel.runs;
        expect(run.status).toBe('failed');
        expect(run.errorMessages).toEqual([expectedMessage]);
        expect(run.durationMs).toEqual(expect.any(Number));
        expect(errorSpy).toHaveBeenCalledWith(
          expect.stringContaining('Échec du pipeline'),
          outcome.stderr,
        );

        const detail = await request(server())
          .get(`/api/v1/admin/pipeline/runs/${started.body.id}`)
          .set('Authorization', `Bearer ${adminToken}`);
        expect(detail.status).toBe(200);
        expect(detail.body.status).toBe('failed');
        expect(JSON.stringify(detail.body)).not.toMatch(
          /Traceback|ENOENT|bronze\.py|C:\\/,
        );

        const nextResponse = await startAsAdmin();
        expect(nextResponse.status).toBe(202);
      },
    );

    it('libère le verrou après une erreur inattendue sans faire tomber le serveur', async () => {
      await startAsAdmin();
      python.crash(new Error('connexion perdue vers /var/lib/python3'));
      await waitUntil(() => runModel.runs[0].status !== 'running');

      expect(runModel.runs[0].status).toBe('failed');
      expect(runModel.runs[0].errorMessages).toEqual([
        UNEXPECTED_FAILURE_MESSAGE,
      ]);

      const health = await request(server()).get('/api/v1/health');
      expect(health.status).toBe(200);

      const nextResponse = await startAsAdmin();
      expect(nextResponse.status).toBe(202);
    });
  });

  describe('Routes de consultation réservées à l’admin', () => {
    beforeEach(async () => {
      await createPipelineApp(new InMemoryPipelineRunModel());
    });

    it.each(['/api/v1/admin/pipeline/runs', '/api/v1/admin/stats'])(
      'refuse %s à un utilisateur avec le rôle user',
      async (route) => {
        const response = await request(server())
          .get(route)
          .set('Authorization', `Bearer ${userToken}`);

        expect(response.status).toBe(403);
      },
    );

    it('donne l’historique à un admin', async () => {
      await startAsAdmin();

      const response = await request(server())
        .get('/api/v1/admin/pipeline/runs')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0]).toMatchObject({
        trigger: 'manual',
        status: 'running',
      });
    });
  });

  describe('Tâche périodique', () => {
    beforeEach(async () => {
      await createPipelineApp(new InMemoryPipelineRunModel());
    });

    it('saute son tour sans erreur et l’écrit en warn quand le verrou est pris', async () => {
      const warnSpy = jest.spyOn(Logger.prototype, 'warn');
      await startAsAdmin();
      process.env.PIPELINE_CRON_ENABLED = 'true';

      await expect(
        testApp.app.get(PipelineScheduler).executerChaqueNuit(),
      ).resolves.toBeUndefined();

      expect(runModel.runs).toHaveLength(1);
      expect(python.calls).toBe(1);
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringMatching(/déjà en cours/),
      );
    });

    it('crée une exécution scheduled et attend sa fin quand le verrou est libre', async () => {
      process.env.PIPELINE_CRON_ENABLED = 'true';

      const scheduled = testApp.app.get(PipelineScheduler).executerChaqueNuit();
      await waitUntil(() => python.calls === 1);
      expect(runModel.runs[0]).toMatchObject({
        trigger: 'scheduled',
        status: 'running',
      });

      python.finish({ exitCode: 0 });
      await scheduled;

      expect(runModel.runs[0].status).toBe('succeeded');
    });

    it('ne fait rien quand PIPELINE_CRON_ENABLED vaut false', async () => {
      process.env.PIPELINE_CRON_ENABLED = 'false';

      await testApp.app.get(PipelineScheduler).executerChaqueNuit();

      expect(runModel.runs).toHaveLength(0);
      expect(python.calls).toBe(0);
    });
  });

  describe('Réconciliation au démarrage', () => {
    it('passe à failed les exécutions restées running et laisse les autres intactes', async () => {
      const model = new InMemoryPipelineRunModel();
      const startedAt = new Date(Date.now() - 60_000);
      const interruptedManual = model.seed({
        startedAt,
        trigger: 'manual',
        status: 'running',
      });
      const interruptedScheduled = model.seed({
        startedAt,
        trigger: 'scheduled',
        status: 'running',
      });
      const finished = model.seed({
        startedAt,
        trigger: 'scheduled',
        status: 'succeeded',
        endedAt: new Date(),
      });

      await createPipelineApp(model);

      for (const run of [interruptedManual, interruptedScheduled]) {
        expect(run.status).toBe('failed');
        expect(run.errorMessages).toEqual([INTERRUPTED_RUN_MESSAGE]);
        expect(run.endedAt).toBeInstanceOf(Date);
        expect(run.durationMs).toBeGreaterThanOrEqual(60_000);
        expect(run.saveCount).toBe(1);
      }
      expect(finished.status).toBe('succeeded');
      expect(finished.saveCount).toBe(0);

      const response = await startAsAdmin();
      expect(response.status).toBe(202);
    });
  });
});
