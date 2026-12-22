#!/bin/bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."
exec node tools/testing/scenario-runner.mjs "${SCENARIO_PROJECT_NAMESPACE:-singlepagestartup}"
