/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.test.js'],
  // Run suites sequentially so they don't race each other on the shared test DB.
  // --runInBand is also passed via the npm script as a reminder, but this
  // config makes it explicit for any direct `jest` invocations too.
  maxWorkers: 1,
  // Give each test file a generous timeout — DB resets can take a moment
  testTimeout: 30000,
  // Collect coverage from source files only
  collectCoverageFrom: [
    'src/**/*.js',
    '!src/sql/**',
  ],
  verbose: true,
};
