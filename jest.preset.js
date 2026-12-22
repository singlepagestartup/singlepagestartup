const nxPreset = require("@nx/jest/preset").default;

// Integration and scenario projects supply their own positive testMatch.
module.exports = {
  ...nxPreset,
  testMatch: [
    ...nxPreset.testMatch,
    "!**/integration.spec.ts?(x)",
    "!**/scenario.spec.ts?(x)",
    "!**/*.integration.spec.ts?(x)",
    "!**/*.scenario.spec.ts?(x)",
  ],
};
