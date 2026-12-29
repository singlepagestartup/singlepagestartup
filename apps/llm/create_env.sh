#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"
. ../../tools/deployer/get_available_port.sh

if [ -f .env ]; then
    echo "File .env already exists"
    exit 0
fi

# Publish a complete environment only after all credentials and ports are ready.
origin=$(git remote get-url origin)
REPO_NAME=$(basename -s .git "$origin")
umask 077
env_file=$(mktemp .env.XXXXXX)
trap 'rm "$env_file"' EXIT

add_env() {
    printf '%s=%s\n' "$1" "$2" >> "$env_file"
}

add_env "COMPOSE_PROJECT_NAME" "$REPO_NAME"
add_env "WHISPER_MODEL" "openai/whisper-small"
add_env "WHISPER_DEVICE" "cpu"
add_env "WHISPER_COMPUTE_TYPE" "int8"
add_env "HF_TOKEN" ""
add_env "OPENAI_API_KEY" ""
add_env "OPEN_AI_API_KEY" ""
add_env "ANTHROPIC_API_KEY" ""
add_env "LLM_PRELOAD_MODEL_IDS" ""
add_env "LLM_MAX_LOADED_HF_MODELS" "1"

OLLAMA_PORT=$(get_available_port 11434)

add_env "OLLAMA_PORT" "$OLLAMA_PORT"
add_env "OLLAMA_URL" "http://localhost:$OLLAMA_PORT"
add_env "OLLAMA_EMBED_MODEL" "nomic-embed-text"
add_env "OLLAMA_EMBED_DIMENSIONS" "768"
add_env "OLLAMA_MODEL_IDS" "nomic-embed-text"
add_env "OLLAMA_MODELS_DIR" ".ollama/models"

mv "$env_file" .env
trap - EXIT
echo "Created /llm/.env file"
