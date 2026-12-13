
import { PythonExecutionService } from './python-execution.service';

describe('PythonExecutionService', () => {

    const service = new PythonExecutionService();

    // Sauvegarder la configuration existante
    const ancienScript = process.env.PIPELINE_SCRIPT;
    const ancienPython = process.env.PYTHON_BIN;

    afterAll(() => {
        // Restaurer la configuration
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

        // Utiliser le script de test
        process.env.PYTHON_BIN = process.env.PYTHON_BIN ?? 'python3';
        process.env.PIPELINE_SCRIPT = 'pipeline/test_run.py';

        // Lancer Python depuis NestJS
        const resultat = await service.executer();

        // Vérifier le code de sortie
        expect(resultat.exitCode).toBe(0);

        // Vérifier qu'il n'y a pas eu de timeout
        expect(resultat.timeout).toBe(false);

        // Vérifier le message envoyé par Python
        expect(resultat.stdout).toContain(
            'Test du pipeline réussi',
        );
    });
});
