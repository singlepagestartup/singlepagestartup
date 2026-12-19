#!/bin/bash
set -euo pipefail

# Keep the caller's apps/api/.env even when the script is linked into a test fixture.
script="$(realpath "${BASH_SOURCE[0]}")"
cd "$(dirname "${BASH_SOURCE[0]}")"
exec bun --tsconfig-override "$(dirname "$script")/../../tsconfig.base.json" \
  "$(dirname "$script")/src/db/first-administrator.ts" "$@"
