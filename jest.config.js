/** Jest projects: pure game-logic unit tests, and database tests against a throwaway local Postgres. */
const transform = { '^.+\\.[jt]sx?$': 'babel-jest' };
const moduleNameMapper = { '^@/(.*)$': '<rootDir>/src/$1', '^@game/(.*)$': '<rootDir>/supabase/functions/_shared/game/$1' };
module.exports = {
  projects: [
    {
      displayName: 'unit',
      testEnvironment: 'node',
      transform,
      moduleNameMapper,
      testMatch: ['<rootDir>/src/**/__tests__/**/*.test.ts', '<rootDir>/supabase/functions/_shared/**/__tests__/**/*.test.ts'],
    },
    {
      displayName: 'db',
      testEnvironment: 'node',
      transform,
      moduleNameMapper,
      testMatch: ['<rootDir>/tests/db/**/*.test.ts'],
    },
  ],
};
