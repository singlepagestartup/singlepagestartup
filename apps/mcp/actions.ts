import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  registerPrompts,
  registerResources,
  registerTools,
} from "./content-management";
import { MCP_SERVER_INSTRUCTIONS } from "./lib/guidance";
import { getMcpServerInfo } from "./lib/server-info";

const registrations = {
  resources: registerResources,
  tools: registerTools,
  prompts: registerPrompts,
};

export const mcpCapabilities = Object.fromEntries(
  Object.keys(registrations).map((capability) => [capability, true] as const),
);

export function createMcpServer() {
  const mcp = new McpServer(getMcpServerInfo(), {
    instructions: MCP_SERVER_INSTRUCTIONS,
    maxToolInputElements: 10_000,
  });

  for (const register of Object.values(registrations)) register(mcp);

  return mcp;
}
