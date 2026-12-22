export default {
  displayName: "@sps/api",
  preset: "../../jest.server-preset.js",
  // Loaded API workers can need more than Jest's 500 ms to close IPC.
  workerGracefulExitTimeout: 5000,
  testPathIgnorePatterns: [
    "<rootDir>/specs/integration/",
    "<rootDir>/specs/scenario/",
  ],
};
