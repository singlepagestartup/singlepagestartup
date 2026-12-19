#!/bin/bash
set -euo pipefail

if [ "$#" -gt 1 ] || { [ "$#" -eq 1 ] && [ "$1" != "--first-admin" ]; }; then
  echo "Usage: ./up.sh [--first-admin]" >&2
  exit 1
fi

./create_env.sh
(cd apps/db && ./up.sh)
(cd apps/redis && ./up.sh)
if [ "${START_LLM:-false}" = "true" ]; then
  (cd apps/llm && ./up.sh)
else
  echo "Skipping apps/llm startup. Run START_LLM=true ./up.sh or apps/llm/up.sh to start the local LLM gateway."
fi
npx nx run api:db:migrate
if [ "${1:-}" = "--first-admin" ]; then
  npx nx run api:db:seed
  ./apps/api/create_rbac_subject.sh
fi
