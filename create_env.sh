#!/bin/bash

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

write_runtime_env() {
  local target_path="$1"

  # Deployment variables are injected by Docker/Swarm through env_file.
  # Materialize that process environment for applications that load `.env`.
  umask 077
  printenv > "$target_path"
  chmod 600 "$target_path"
}

write_host_runtime_env() {
  local target_path="apps/host/.env.local"

  umask 077
  : > "$target_path"

  # Next.js public variables may be baked into this file during image build.
  if [ -f apps/host/.env.production ]; then
    cat apps/host/.env.production >> "$target_path"
  fi

  printenv >> "$target_path"
  chmod 600 "$target_path"
}

# Stop before creating runtime files, seeding the API or warming Host.
if [[ "${2:-}" == deployment && ( "${1:-}" == api || "${1:-}" == host ) ]]; then
  . "$REPO_ROOT/tools/deployer/get_env.sh" || exit 1
  require_host_revalidation_secret "${HOST_SERVICE_REVALIDATION_SECRET:-}" || exit 1
fi

if [ "$1" = "host" ]; then
  if [ "$2" = "deployment" ]; then
    write_host_runtime_env
    exit 0
  fi
elif [ "$1" = "api" ]; then
  if [ "$2" = "deployment" ]; then
    write_runtime_env "apps/api/.env"
    exit 0
  fi
elif [ "$1" = "telegram" ]; then
  if [ "$2" = "deployment" ]; then
    write_runtime_env "apps/telegram/.env"
    exit 0
  fi
elif [ "$1" = "mcp" ]; then
  if [ "$2" = "deployment" ]; then
    write_runtime_env "apps/mcp/.env"
    exit 0
  fi
fi

# The API's script runs before the host, Telegram and MCP scripts, which copy
# the secrets it generates from apps/api/.env. Host also reads the MCP URL.
for app in db redis api mcp host telegram; do
  # Only Host merges missing settings into an existing local file.
  if [ "$app" = host ] || [ ! -f "$REPO_ROOT/apps/$app/.env" ]; then
    (cd "$REPO_ROOT/apps/$app" && ./create_env.sh) || exit 1
  fi
done
