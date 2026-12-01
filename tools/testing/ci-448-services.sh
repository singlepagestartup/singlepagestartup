#!/usr/bin/env bash
set -euo pipefail
mkdir -p .nx/issue-448-local
umask 077
export DATABASE_HOST=127.0.0.1 DATABASE_PORT=25448 DATABASE_NAME=wallets DATABASE_USERNAME=wallet_app DATABASE_NO_SSL=true
export DATABASE_PASSWORD="$(openssl rand -hex 18)" POSTGRES_PASSWORD="$(openssl rand -hex 18)"
export POSTGRES_USER=wallet_admin POSTGRES_DB="$DATABASE_NAME"
export KV_HOST=127.0.0.1 KV_PORT=26448 KV_PROVIDER=redis KV_PASSWORD="$(openssl rand -hex 18)"
export API_SERVICE_PORT=24448 API_SERVICE_URL=http://127.0.0.1:24448 NEXT_PUBLIC_API_SERVICE_URL=http://127.0.0.1:24448
export HOST_SERVICE_URL=http://127.0.0.1:24449 NEXT_PUBLIC_HOST_SERVICE_URL=http://127.0.0.1:24449 NEXT_PUBLIC_API_SERVICE_WS_URL=ws://127.0.0.1:24448
for key in RBAC_SECRET_KEY RBAC_JWT_SECRET RBAC_COOKIE_SESSION_SECRET HOST_SERVICE_REVALIDATION_SECRET MCP_SERVICE_INTERNAL_TOKEN_EXCHANGE_SECRET; do
  export "$key=$(openssl rand -hex 32)"
  echo "::add-mask::${!key}"
done
for key in DATABASE_PASSWORD POSTGRES_PASSWORD KV_PASSWORD; do echo "::add-mask::${!key}"; done
for key in DATABASE_HOST DATABASE_PORT DATABASE_NAME DATABASE_USERNAME DATABASE_NO_SSL DATABASE_PASSWORD KV_HOST KV_PORT KV_PROVIDER KV_PASSWORD API_SERVICE_PORT API_SERVICE_URL NEXT_PUBLIC_API_SERVICE_URL HOST_SERVICE_URL NEXT_PUBLIC_HOST_SERVICE_URL NEXT_PUBLIC_API_SERVICE_WS_URL RBAC_SECRET_KEY RBAC_JWT_SECRET RBAC_COOKIE_SESSION_SECRET HOST_SERVICE_REVALIDATION_SECRET MCP_SERVICE_INTERNAL_TOKEN_EXCHANGE_SECRET; do
  echo "$key=${!key}" >> apps/api/.env
done
cat apps/api/.env >> "$GITHUB_ENV"
docker run -d --name wallet-db -e POSTGRES_USER -e POSTGRES_DB -e POSTGRES_PASSWORD -e DATABASE_USERNAME -e DATABASE_PASSWORD -v "$PWD/apps/db/create_application_role.sh:/docker-entrypoint-initdb.d/create_application_role.sh:ro" -p 127.0.0.1:25448:5432 pgvector/pgvector:pg17
docker run -d --name wallet-kv -p 127.0.0.1:26448:6379 redis:alpine redis-server --requirepass "$KV_PASSWORD"
for wait in $(seq 1 90); do
  if PGPASSWORD="$DATABASE_PASSWORD" psql -h 127.0.0.1 -p 25448 -U "$DATABASE_USERNAME" -d "$DATABASE_NAME" -tAc 'SELECT 1' > /dev/null 2>&1; then break; fi
  sleep 2
done
if [[ "${SKIP_MIGRATE:-0}" == 1 ]]; then exit 0; fi
# Use the repository target and retain only progress markers in the runner output.
export NX_SKIP_NX_CACHE=true
bash migrate.sh > "$RUNNER_TEMP/migrations.log" 2>&1 || { tail -45 "$RUNNER_TEMP/migrations.log"; exit 1; }
