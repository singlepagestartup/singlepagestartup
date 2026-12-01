#!/usr/bin/env bash
set -euo pipefail
artifacts="$RUNNER_TEMP"
cat > "$RUNNER_TEMP/ci448-target.py" <<'PY'
import json
import shlex
import subprocess
import sys
from pathlib import Path

root = Path.cwd()

def run(target):
    project, name = target.split(":", 1)
    directory = "libs/providers/db" if project == "@sps/providers-db" else "libs/modules/" + project.removeprefix("@sps/")
    config = json.loads((root / directory / "project.json").read_text())
    definition = config["targets"][name]
    options = definition["options"]
    if definition["executor"] != "nx:run-commands" or set(options) - {"commands","command","parallel","envFile","cwd"}:
        raise ValueError(f"Unrecognized migration target {target}")
    if options.get("envFile") not in (None, "apps/api/.env"):
        raise ValueError(f"Unexpected environment for {target}")
    commands = options.get("commands", [options.get("command")])
    if len(commands) > 1 and options.get("parallel") is not False:
        raise ValueError(f"Migration group {target} does not specify a serial order")
    for item in commands:
        command = item if isinstance(item, str) else item["command"]
        arguments = shlex.split(command)
        if arguments[:2] == ["nx","run"] and len(arguments) == 3:
            run(arguments[2])
        else:
            if arguments[0] != "bun":
                raise ValueError(f"Unrecognized migration command in {target}: {command}")
            print(f"{target}: {command}", flush=True)
            subprocess.run(arguments, cwd=root / options.get("cwd", "."), check=True)

run(sys.argv[1])
PY

migrate() {
  local stage="$1"
  echo "Migrating $stage from $(git rev-parse --short HEAD)"
  if ! sed -E 's#^npx nx run ([^ ]+)$#python3 "$RUNNER_TEMP/ci448-target.py" \1#' migrate.sh |
      bash > "$artifacts/$stage.log" 2>&1; then
    tail -45 "$artifacts/$stage.log"
    return 1
  fi
}
migrate current
