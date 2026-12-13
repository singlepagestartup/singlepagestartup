import "./env";
import { createMcpServer } from "./actions.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { installMcpFetchAuthForwarding } from "./lib/auth-context.js";

installMcpFetchAuthForwarding();
const transport = new StdioServerTransport();
createMcpServer()
  .connect(transport)
  .catch((err) => {
    console.error("MCP connection error:", err);
  });
