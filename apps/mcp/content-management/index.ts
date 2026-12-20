import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { composeMcpCatalog } from "./registrations";
import { singlepage } from "./singlepage";
import { startup } from "./startup";
import type { IMcpDefinition } from "./types";

export const effectiveCatalog = composeMcpCatalog(singlepage, startup);

function registerDefinitions(
  server: McpServer,
  ...kinds: IMcpDefinition["kind"][]
) {
  for (const definition of effectiveCatalog.definitions) {
    if (kinds.includes(definition.kind)) {
      definition.register(server);
    }
  }
}

export function registerTools(server: McpServer) {
  registerDefinitions(server, "tool");
}

export function registerResources(server: McpServer) {
  registerDefinitions(server, "resource", "resourceTemplate");
}

export function registerPrompts(server: McpServer) {
  registerDefinitions(server, "prompt");
}
