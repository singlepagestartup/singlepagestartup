import packageJson from "../package.json";

export function getMcpServerInfo() {
  return {
    name: process.env["MCP_SERVER_NAME"]?.trim() || packageJson.name,
    version: process.env["MCP_SERVER_VERSION"]?.trim() || packageJson.version,
  };
}
