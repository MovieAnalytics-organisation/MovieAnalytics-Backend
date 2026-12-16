import { PythonExecutionService } from './python-execution.service';

describe('PythonExecutionService', () => {
  const service = new PythonExecutionService();

  const ancienScript = process.env.PIPELINE_SCRIPT;
  const ancienPython = process.env.PYTHON_BIN;

  afterAll(() => {
    if (ancienScript === undefined) {
      delete process.env.PIPELINE_SCRIPT;
    } else {
      process.env.PIPELINE_SCRIPT = ancienScript;
    }

    if (ancienPython === undefined) {
      delete process.env.PYTHON_BIN;
    } else {
      process.env.PYTHON_BIN = ancienPython;
    }
  });

  it('doit exécuter le script Python avec succès', async () => {
    process.env.PYTHON_BIN =
      ancienPython || (process.platform === 'win32' ? 'python' : 'python3');
    process.env.PIPELINE_SCRIPT = 'pipeline/test_run.py';

    const resultat = await service.executer();

    expect(resultat.exitCode).toBe(0);
    expect(resultat.timeout).toBe(false);
    expect(resultat.stdout).toContain('Test du pipeline réussi');
  });
});
