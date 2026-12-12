#!/bin/bash
set -eu
. ../../tools/deployer/get_env.sh

target=.env.development.local
umask 077

# Preserve local overrides, including public URLs for development tunnels.
add_missing_env() {
    if ! grep -qE "^[[:space:]]*(export[[:space:]]+)?$1[[:space:]]*=" "$target"; then
        printf '\n%s=%s\n' "$1" "$2" >> "$target"
    fi
}

touch "$target"
chmod 600 "$target"
for key in HOST_SERVICE_REVALIDATION_SECRET RBAC_SECRET_KEY; do
    value=$(get_env "${BASH_SOURCE[0]}" "$key" "../api/.env")
    if [ -z "$value" ]; then
        echo "Missing $key in apps/api/.env" >&2
        exit 1
    fi
    add_missing_env "$key" "$value"
done

host_url=""
if [ -n "${CODESPACE_NAME:-}" ]; then
    api_host="$CODESPACE_NAME-4000.app.github.dev"
    host_url="https://$CODESPACE_NAME-3000.app.github.dev"
elif [ -n "${GITPOD_WORKSPACE_URL:-}" ]; then
    workspace_host=${GITPOD_WORKSPACE_URL#https://}
    api_host="4000-$workspace_host"
    host_url="https://3000-$workspace_host"
fi

if [ -n "$host_url" ]; then
    add_missing_env NEXT_PUBLIC_API_SERVICE_URL "https://$api_host"
    add_missing_env NEXT_PUBLIC_API_SERVICE_WS_URL "wss://$api_host"
    add_missing_env NEXT_PUBLIC_HOST_SERVICE_URL "$host_url"
    add_missing_env API_SERVICE_URL "http://localhost:4000"
fi

# Leave discovery unset until MCP provides an endpoint. Read dotenv as data.
if [ -f ../mcp/.env ]; then
    mcp_url=$(node <<'NODE'
const { existsSync, readFileSync } = require("node:fs");
const { parseEnv } = require("node:util");

const hostEnvs = [process.env];
for (const file of [".env.development.local", ".env.local", ".env.development", ".env"]) {
    if (existsSync(file)) hostEnvs.push(parseEnv(readFileSync(file, "utf8")));
}
const getHostEnv = (key) => hostEnvs.find((env) => Object.hasOwn(env, key))?.[key];
if (getHostEnv("HOST_PUBLIC_MCP_URL") !== undefined) process.exit(0);

const { MCP_SERVICE_PUBLIC_URL } = parseEnv(readFileSync("../mcp/.env", "utf8"));
const endpointParts = /^https?:\/\/([^/@\s\\?#$]+)\/mcp\/?$/i.exec(MCP_SERVICE_PUBLIC_URL ?? "");
if (!endpointParts) process.exit(0);
const endpoint = URL.parse(MCP_SERVICE_PUBLIC_URL);
if (!endpoint || !["/mcp", "/mcp/"].includes(endpoint.pathname)) process.exit(0);

const isLoopback = (url) => ["localhost", "127.0.0.1", "[::1]"].includes(url?.hostname);
const loopbackAuthority = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;
const host = URL.parse(getHostEnv("NEXT_PUBLIC_HOST_SERVICE_URL") || "http://localhost:3000");
if (isLoopback(endpoint)) {
    if (!loopbackAuthority.test(endpointParts[1]) || !isLoopback(host) ||
        process.env.CODESPACE_NAME || process.env.GITPOD_WORKSPACE_URL) process.exit(0);
} else if (endpoint.protocol !== "https:") {
    process.exit(0);
}

console.log(endpoint.href);
NODE
    )
    if [ -n "$mcp_url" ]; then
        add_missing_env HOST_PUBLIC_MCP_URL "$mcp_url"
    fi
fi
