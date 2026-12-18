#!/usr/bin/env bash
set -euo pipefail
exec bash "$(dirname "$0")/browser.sh" ./tools/testing/wallet-deposit.browser.spec.mjs
