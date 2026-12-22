const client = require("./jest.client-preset.js");
const integration = require("./jest.integration-preset.js");

module.exports = {
  ...integration,
  transform: client.transform,
};
