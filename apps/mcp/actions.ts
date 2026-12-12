import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { MCP_SERVER_INFO } from "@sps/shared-utils";
import {
  registerPrompts as contentManagementRegisterPrompts,
  registerResources as contentManagementRegisterResources,
  registerTools as contentManagementRegisterTools,
} from "./content-management";
import { SPS_MCP_SERVER_INSTRUCTIONS } from "./lib/guidance";

export function createMcpServer() {
  const mcp = new McpServer(MCP_SERVER_INFO, {
    instructions: SPS_MCP_SERVER_INSTRUCTIONS,
    maxToolInputElements: 10_000,
  });

  contentManagementRegisterResources(mcp);
  contentManagementRegisterTools(mcp);
  contentManagementRegisterPrompts(mcp);

  return mcp;
}

export const mcp = createMcpServer();
