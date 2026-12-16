#!/usr/bin/env bash
# The DNS play runs on the control node. It needs no server inventory or SSH.
set -e
cd "$(dirname "$0")"
. ./ansible_vars.sh

case "${1:-}" in
    present|absent)
        STATE="$1"
        ENVIRONMENT_TYPE="${2:-}"
        . ./get_env.sh
        for key in DOMAIN PROJECT_NAME HOST_SERVICE_SUBDOMAIN MCP_SERVICE_SUBDOMAIN \
            HOST_PUBLIC_MCP_URL MCP_DNSSEC_ENABLED ROOT_CLOUDFLARE_ACCOUNT_EMAIL ROOT_CLOUDFLARE_ACCOUNT_API_KEY
        do
            value=$(get_env "./${BASH_SOURCE##*/}" "$key")
            printf -v "$key" '%s' "$value"
        done
        ;;
    release)
        # A partial set of repository variables must never withdraw a live record.
        STATE=release
        ENVIRONMENT_TYPE=production
        if [[ -z "$DOMAIN" || -z "$PROJECT_NAME" || -z "$HOST_PUBLIC_MCP_URL" ]]; then
            echo "Skipping MCP DNS because the release has no local MCP configuration."
            exit 0
        fi
        ;;
    *)
        echo "Usage: $0 {present|absent} [production|preview] or $0 release" >&2
        exit 1
        ;;
esac

SERVICE_URL="${MCP_SERVICE_SUBDOMAIN:-mcp}.$DOMAIN"
if [[ "$1" == release && "${HOST_PUBLIC_MCP_URL%/}" != "https://$SERVICE_URL/mcp" ]]; then
    echo "Skipping MCP DNS because the release uses an external endpoint."
    exit 0
fi
if [[ "$1" == release && -n "$MCP_SERVICE_PUBLIC_URL" && "${MCP_SERVICE_PUBLIC_URL%/}" != "${HOST_PUBLIC_MCP_URL%/}" ]]; then
    echo "The deployed MCP URL differs from the requested address. Deploy MCP before moving discovery."
    exit 0
fi

ansible_with_vars ./cloudflare/mcp_dns_aid.yaml --localhost \
    STATE DOMAIN SERVICE_URL HOST_SERVICE_SUBDOMAIN HOST_PUBLIC_MCP_URL PROJECT_NAME ENVIRONMENT_TYPE \
    MCP_DNSSEC_ENABLED ROOT_CLOUDFLARE_ACCOUNT_EMAIL ROOT_CLOUDFLARE_ACCOUNT_API_KEY
