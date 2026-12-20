#!/bin/bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."
if [[ $# != 2 ]]; then
  echo "Usage: bash tools/testing/test-scenario-issue.sh <project-namespace> <issue-number>" >&2
  exit 1
fi
exec node tools/testing/scenario-runner.mjs "$1" "$2"
