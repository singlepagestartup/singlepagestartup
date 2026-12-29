#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"
./create_env.sh
docker compose up -d --wait
