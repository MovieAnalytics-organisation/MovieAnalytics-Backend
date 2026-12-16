import type { Config } from 'jest';

const config: Config = {
  rootDir: '.',

  projects: [
    '<rootDir>/jest.config.ts',
    {
      displayName: 'e2e',
      rootDir: '.',
      roots: ['<rootDir>/test'],
      moduleFileExtensions: ['js', 'json', 'ts'],
      testEnvironment: 'node',
      testRegex: '.e2e-spec.ts$',
      transform: {
        '^.+\\.(t|j)s$': ['ts-jest', { tsconfig: { rootDir: '.' } }],
      },
    },
  ],

  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/main.ts',
    '!src/**/*.module.ts',
    '!src/**/schemas/**',
    '!src/**/dto/**',
    '!src/modules/**',
    '!src/**/*.spec.ts',
  ],

  coverageDirectory: './coverage',
  coverageReporters: ['text', 'text-summary', 'html', 'lcov', 'json-summary'],

  maxWorkers: 1,
  testTimeout: 30000,
};

export default config;
