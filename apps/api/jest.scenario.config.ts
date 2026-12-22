export default {
  displayName: "@sps/api:scenario",
  preset: "../../jest.server-preset.js",
  roots: ["<rootDir>/specs/scenario", "<rootDir>/../../libs/modules"],
  testMatch: [
    "<rootDir>/../../libs/modules/**/scenario.spec.ts?(x)",
    "<rootDir>/specs/scenario/**/scenario.spec.ts?(x)",
    "<rootDir>/specs/scenario/**/*.scenario.spec.ts?(x)",
  ],
  setupFilesAfterEnv: ["<rootDir>/specs/scenario/jest.setup.ts"],
  moduleNameMapper: {
    "^server-only$": "<rootDir>/specs/scenario/test-utils/noop-module.ts",
    "^client-only$": "<rootDir>/specs/scenario/test-utils/noop-module.ts",
  },
  maxWorkers: 1,
};
