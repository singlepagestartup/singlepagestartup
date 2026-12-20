import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { effectiveCatalog } from "./content-management";
import { getMcpServerInfo } from "./lib/server-info";

export const mcpCapabilities = effectiveCatalog.capabilities;

export function createMcpServer(catalog = effectiveCatalog) {
  const server = new McpServer(getMcpServerInfo(), {
    instructions: catalog.instructions,
    maxToolInputElements: 10_000,
  });

  for (const definition of catalog.definitions) {
    definition.register(server);
  }

  return server;
}
