#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"
./create_env.sh
docker compose up -d --wait
docker compose exec -T db /docker-entrypoint-initdb.d/create_application_role.sh --check-login
