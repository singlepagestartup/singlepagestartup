export default {
  displayName: "host:integration",
  preset: "../../jest.client-integration-preset.js",
  moduleNameMapper: {
    "^server-only$": "<rootDir>/../../node_modules/server-only/empty.js",
  },
};
