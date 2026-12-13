const { existsSync, readFileSync } = require("node:fs");
const { parseEnv } = require("node:util");
const {
  isLoopbackAuthority,
  resolveMcpDiscovery,
} = require("../../libs/shared/utils/src/lib/routes/mcp-discovery.ts");

const tunnel = process.env.CODESPACE_NAME || process.env.GITPOD_WORKSPACE_URL;
// Node preserves existing process values. Load Next.js env files in priority order.
const envFiles = [
  ".env.development.local",
  ".env.local",
  ".env.development",
  ".env",
];
for (const file of envFiles) {
  if (existsSync(file)) {
    process.loadEnvFile(file);
  }
}
if (Object.hasOwn(process.env, "HOST_PUBLIC_MCP_URL")) {
  process.exit(0);
}

const mcpEnv = parseEnv(readFileSync("../mcp/.env", "utf8"));
const mcpUrl = mcpEnv.MCP_SERVICE_PUBLIC_URL;
const discovery = resolveMcpDiscovery(
  process.env.NEXT_PUBLIC_HOST_SERVICE_URL || "http://localhost:3000",
  mcpUrl,
);
if (!discovery || new URL(mcpUrl).pathname === "/") {
  process.exit(0);
}

const { host, endpoint } = discovery;
if (
  isLoopbackAuthority(endpoint.host) &&
  (tunnel || !isLoopbackAuthority(host.host))
) {
  process.exit(0);
}

console.log(endpoint.href);
