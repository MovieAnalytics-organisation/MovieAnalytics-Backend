import type { Config } from 'jest';

// Couverture combinée : tests unitaires (src/**/*.spec.ts) + tests e2e (test/**/*.e2e-spec.ts)
const config: Config = {
  rootDir: '.',

  // Lance les deux configurations existantes, sans les modifier
  projects: ['<rootDir>/jest.config.ts', '<rootDir>/test/jest-e2e.json'],

  // Code mesuré : seulement les fichiers qui contiennent de la logique
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/main.ts',
    '!src/**/*.module.ts',
    '!src/**/schemas/**',
    '!src/**/dto/**',
    '!src/modules/**',
    '!src/**/*.spec.ts',
  ],

  // Rapports : tableau dans le terminal + rapport HTML (le « fichier de sortie »)
  coverageDirectory: './coverage',
  coverageReporters: ['text', 'html', 'lcov', 'json-summary'],

  // Les tests e2e doivent s'exécuter un à la fois (comme dans jest-e2e.json)
  maxWorkers: 1,
};

export default config;