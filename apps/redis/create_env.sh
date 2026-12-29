#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"
. ../../tools/deployer/get_available_port.sh
. ../../tools/deployer/generate_secret.sh

if [ -f .env ]; then
    echo "File .env already exists"
    exit 0
fi

# Publish a complete environment only after all credentials and ports are ready.
origin=$(git remote get-url origin)
REPO_NAME=$(basename -s .git "$origin")
umask 077
env_file=$(mktemp .env.XXXXXX)
trap 'rm "$env_file"' EXIT

add_env() {
    printf '%s=%s\n' "$1" "$2" >> "$env_file"
}

add_env "COMPOSE_PROJECT_NAME" "$REPO_NAME"

# Never switch an existing data directory to an empty Docker volume.
if [ ! -d ./redis_data ]; then
    add_env "REDIS_DATA_SOURCE" "redisdata"
fi

add_env "REDIS_DATABASES" 16

add_env "REDIS_MAXMEMORY" "256mb"

add_env "REDIS_MAXMEMORY_POLICY" "volatile-lru"

REDIS_PASSWORD=$(generate_secret 32) || exit 1

add_env "REDIS_PASSWORD" "$REDIS_PASSWORD"

REDIS_PORT=$(get_available_port 6379)

add_env "REDIS_PORT" "$REDIS_PORT"

mv "$env_file" .env
trap - EXIT
echo "Created /redis/.env file"
