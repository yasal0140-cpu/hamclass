module.exports = {
  rootDir: '..',
  testEnvironment: 'jsdom',
  testRegex: '(web|packages/shared)/.*\\.spec\\.(ts|tsx)$',
  modulePathIgnorePatterns: ['\\.kilo/'],
  moduleNameMapper: {
    '^shared$': '<rootDir>/packages/shared/src/index.ts',
  },
  transform: {
    '^.+\\.(t|j)sx?$': [
      'ts-jest',
      {
        diagnostics: false,
        tsconfig: '<rootDir>/web/tsconfig.test.json',
      },
    ],
  },
  setupFilesAfterEnv: ['<rootDir>/web/jest.setup.ts'],
};
