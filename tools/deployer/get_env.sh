#!/bin/bash

get_env() {
    local CALLER_SCRIPT="$1"
    local KEY="$2"
    local ENV_PATH="${3:-.env}"

    local CALLER_DIR="$(dirname "$CALLER_SCRIPT")"
    local ENV_FILE

    if [[ "$ENV_PATH" = /* ]]; then
        ENV_FILE="$(realpath "$ENV_PATH")"
    else
        ENV_FILE="$(realpath "$CALLER_DIR/$ENV_PATH")"
    fi

    if [ ! -f "$ENV_FILE" ]; then
        echo "Error: Environment file '$ENV_FILE' not found at '$ENV_FILE'!" >&2
        return 1
    fi

    local ENV_VALUE=$(grep "^$KEY=" "$ENV_FILE" | cut -d '=' -f2-)

    echo "$ENV_VALUE"
}

get_env_or_default() {
    local CALLER_SCRIPT="$1"
    local KEY="$2"
    local DEFAULT_VALUE="$3"
    local ENV_PATH="${4:-.env}"
    local ENV_VALUE

    ENV_VALUE=$(get_env "$CALLER_SCRIPT" "$KEY" "$ENV_PATH") || return 1

    if [ -z "$ENV_VALUE" ]; then
        echo "$DEFAULT_VALUE"
        return 0
    fi

    echo "$ENV_VALUE"
}

require_host_revalidation_secret() {
    local value="${1:-}"
    if [[ -z "$value" || "$value" =~ [[:space:]] || "$value" =~ ^X{64}$ ]]; then
        echo "Set HOST_SERVICE_REVALIDATION_SECRET to the same nonempty value without whitespace on API and Host." >&2
        return 1
    fi
}

load_host_revalidation_secret() {
    HOST_SERVICE_REVALIDATION_SECRET=$(get_env "$1" HOST_SERVICE_REVALIDATION_SECRET) || return 1
    require_host_revalidation_secret "$HOST_SERVICE_REVALIDATION_SECRET"
}

get_diagnostics_source() {
    local setting=DIAGNOSTICS_SOURCE
    case "${ENVIRONMENT_TYPE:-}:${BRANCH_NAME:-}" in
        PREVIEW:*|preview:*|*:*-preview*) setting=PREVIEW_DIAGNOSTICS_SOURCE ;;
    esac
    get_env "$1" "$setting"
}

# Preview runs from Actions carry BRANCH_NAME but no script argument.
load_indexnow_key() {
    local LC_ALL=C setting=INDEXNOW_KEY
    INDEXNOW_ENABLED=false
    case "$ENVIRONMENT_TYPE:${BRANCH_NAME:-}" in
        *:*-preview*) setting=PREVIEW_INDEXNOW_KEY ;;
        :*|PRODUCTION:*|production:*) INDEXNOW_ENABLED=true ;;
        *) setting=PREVIEW_INDEXNOW_KEY ;;
    esac
    INDEXNOW_KEY=$(get_env "$1" "$setting") || return 1
    if [[ -n "$INDEXNOW_KEY" && ! "$INDEXNOW_KEY" =~ ^[A-Za-z0-9-]{8,128}$ ]]; then
        echo "$setting must contain 8-128 ASCII letters, digits or hyphens" >&2
        return 1
    fi
}

export -f get_env
export -f get_env_or_default
