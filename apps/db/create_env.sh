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
if [ ! -d ./db_data ]; then
    add_env "POSTGRES_DATA_SOURCE" "pgdata"
fi

add_env "POSTGRES_DB" "$REPO_NAME"

# The superuser the PostgreSQL image creates in empty storage. Only
# create_application_role.sh and administration use it.
add_env "POSTGRES_USER" "postgres"

POSTGRES_PASSWORD=$(generate_secret 32) || exit 1

add_env "POSTGRES_PASSWORD" "$POSTGRES_PASSWORD"

# The role apps/api connects as. create_application_role.sh creates it without
# superuser rights and makes it the owner of POSTGRES_DB.
case "$REPO_NAME" in
    postgres|pg_*)
        add_env "DATABASE_USERNAME" "sps_$REPO_NAME"
        ;;
    *)
        add_env "DATABASE_USERNAME" "$REPO_NAME"
        ;;
esac

DATABASE_PASSWORD=$(generate_secret 32) || exit 1

add_env "DATABASE_PASSWORD" "$DATABASE_PASSWORD"

POSTGRES_PORT=$(get_available_port 5432)

add_env "POSTGRES_PORT" "$POSTGRES_PORT"

ADMINER_PORT=$(get_available_port 8080)

add_env "ADMINER_PORT" "$ADMINER_PORT"

mv "$env_file" .env
trap - EXIT
echo "Created /db/.env file"
