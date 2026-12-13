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
    mcp_url=$(NODE_ENV=development node ../../tools/dev/host-mcp-env.cjs)
    if [ -n "$mcp_url" ]; then
        add_missing_env HOST_PUBLIC_MCP_URL "$mcp_url"
    fi
fi
