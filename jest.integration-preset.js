module.exports = {
  ...require("./jest.server-preset.js"),
  testMatch: ["<rootDir>/**/*.integration.spec.ts?(x)"],
};
