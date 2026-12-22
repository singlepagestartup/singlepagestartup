module.exports = {
  ...require("./jest.server-preset.js"),
  // Suites share the connected database. Concurrency tests own their sessions.
  maxWorkers: 1,
  testMatch: [
    "<rootDir>/**/integration.spec.ts?(x)",
    "<rootDir>/**/*.integration.spec.ts?(x)",
  ],
};
