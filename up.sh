#!/bin/bash
set -euo pipefail

if [ "$#" -ne 0 ]; then
  echo "Usage: ./up.sh" >&2
  exit 1
fi

./create_env.sh

# Read only the presence of the literal pair. Older checkouts included a
# placeholder address and a generated password even without configuration.
admin_config=$(awk '
  { sub(/\r$/, "") }
  /^RBAC_SUBJECT_IDENTITY_EMAIL=/ {
    sub(/^RBAC_SUBJECT_IDENTITY_EMAIL=/, "")
    address = tolower($0)
    gsub(/^[[:space:]]+|[[:space:]]+$/, "", address)
    next
  }
  /^RBAC_SUBJECT_IDENTITY_PASSWORD=/ {
    password = length($0) > length("RBAC_SUBJECT_IDENTITY_PASSWORD=")
  }
  END {
    if (address == "admin@example.com" || (!length(address) && !password)) print "skip"
    else if (!length(address) || !password) print "incomplete"
    else print "configured"
  }
' apps/api/.env)
if [ "$admin_config" = incomplete ]; then
  echo "Set both RBAC_SUBJECT_IDENTITY_EMAIL and RBAC_SUBJECT_IDENTITY_PASSWORD in apps/api/.env, or leave both empty." >&2
  exit 1
fi

(cd apps/db && ./up.sh)
(cd apps/redis && ./up.sh)
if [ "${START_LLM:-false}" = "true" ]; then
  (cd apps/llm && ./up.sh)
else
  echo "Skipping apps/llm startup. Run START_LLM=true ./up.sh or apps/llm/up.sh to start the local LLM gateway."
fi
npx nx run api:db:migrate
if [ "${RUN_SEED:-false}" = true ] || [ "$admin_config" = configured ]; then
  npx nx run api:db:seed
fi
if [ "$admin_config" = configured ]; then
  ./apps/api/create_rbac_subject.sh
fi
