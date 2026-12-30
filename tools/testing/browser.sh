#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
# Keep the browser and its driver outside the application dependency tree.
export SPS_PLAYWRIGHT_DIR="${XDG_CACHE_HOME:-$HOME/.cache}/sps-browser/playwright-1.63.0"
if [[ ! -x "$SPS_PLAYWRIGHT_DIR/node_modules/.bin/playwright" ]]; then
  npm install --prefix "$SPS_PLAYWRIGHT_DIR" --ignore-scripts --no-save --no-package-lock --no-audit --no-fund playwright@1.63.0
fi
export PLAYWRIGHT_SKIP_BROWSER_GC=1
if [[ "${SPS_HEADED:-0}" == "1" ]]; then
  "$SPS_PLAYWRIGHT_DIR/node_modules/.bin/playwright" install chromium --no-shell
else
  "$SPS_PLAYWRIGHT_DIR/node_modules/.bin/playwright" install chromium --only-shell
fi
# SDK-backed fixtures use the same local API as the temporary browser servers.
export API_SERVICE_URL="http://127.0.0.1:${SPS_BROWSER_API_PORT:-4100}"
export PATH="$PWD/node_modules/.bin:$PATH"
export NODE_PATH="$PWD/node_modules/next/dist/compiled"
exec bun --env-file=apps/api/.env --tsconfig-override="$PWD/tsconfig.base.json" test "${1:?Pass a browser test file}"
