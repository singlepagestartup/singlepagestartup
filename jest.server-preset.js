const preset = require("./jest.preset.js");

module.exports = {
  ...preset,
  testTimeout: 20000,
  testEnvironment: "node",
  transform: {
    "^.+\\.[tj]sx?$": [
      "ts-jest",
      {
        diagnostics: false,
      },
    ],
  },
  moduleFileExtensions: ["ts", "tsx", "js", "jsx", "html"],
  setupFiles: [`${__dirname}/jest.setup.ts`],
};
