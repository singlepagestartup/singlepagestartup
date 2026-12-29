#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"
./create_env.sh
# A checkout with umask 077 leaves the bind-mounted script unreadable to postgres.
find ./create_application_role.sh -type f ! -perm -0555 -exec chmod 0755 {} +
docker compose up -d --wait
docker compose exec -T db /docker-entrypoint-initdb.d/create_application_role.sh --check-login
