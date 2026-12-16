#!/bin/bash

set -euo pipefail
set +x

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/../../tools/deployer/get_env.sh"

get_last_env() {
    get_env "${BASH_SOURCE[0]}" "$1" | tail -n 1 | tr -d '\r'
}

API_SERVICE_URL_FROM_ENV=$(get_last_env "API_SERVICE_URL")
API_URL="${API_SERVICE_URL_FROM_ENV:-http://localhost:4000}"
CURL_CONNECT_TIMEOUT="${CURL_CONNECT_TIMEOUT:-10}"
CURL_MAX_TIME="${CURL_MAX_TIME:-60}"

RBAC_SUBJECT_IDENTITY_EMAIL=$(get_last_env "RBAC_SUBJECT_IDENTITY_EMAIL")
RBAC_SUBJECT_IDENTITY_PASSWORD=$(get_last_env "RBAC_SUBJECT_IDENTITY_PASSWORD")
RBAC_SECRET_KEY=$(get_last_env "RBAC_SECRET_KEY")

if [ -z "$RBAC_SUBJECT_IDENTITY_EMAIL" ]; then
    echo "Error: RBAC_SUBJECT_IDENTITY_EMAIL is not set" >&2
    exit 1
fi

if [ -z "$RBAC_SUBJECT_IDENTITY_PASSWORD" ]; then
    echo "Error: RBAC_SUBJECT_IDENTITY_PASSWORD is not set" >&2
    exit 1
fi

if [ -z "$RBAC_SECRET_KEY" ]; then
    echo "Error: RBAC_SECRET_KEY is not set" >&2
    exit 1
fi

if ! command -v jq >/dev/null 2>&1; then
    echo "Error: jq is required for create_rbac_subject.sh" >&2
    exit 1
fi

HTTP_CODE=""
RESPONSE_BODY=""
AUTH_JWT_TOKEN=""
AUTH_SUBJECT_ID=""
AUTH_RESPONSE_BODY=""
ADMIN_ROLE_ID=""
IDENTITY_ID=""
SUBJECT_ID=""

can_retry_request() {
    local method="$1"
    local curl_status="$2"
    local http_code="$3"
    local bytes_sent="$4"
    local transfer_ready_at="$5"

    case "$curl_status" in
        5|6|7|28|35|52|55|56) ;;
        *) return 1 ;;
    esac

    if [ "$method" = "GET" ]; then
        return 0
    fi

    # Replay a write only if curl never finished setting up the connection.
    [ "$http_code" = "000" ] && [ "$bytes_sent" = "0" ] && [ "$transfer_ready_at" = "0.000000" ]
}

request() {
    local method="$1"
    local path="$2"
    shift 2
    request_with_form "$method" "$path" "" "$@"
}

request_with_form() {
    local method="$1"
    local path="$2"
    local form_data="$3"
    shift 3

    if [ -n "$form_data" ]; then
        set -- --form 'data=<-' "$@"
    fi

    local response_file metrics bytes_sent transfer_ready_at curl_status
    local attempt=1
    local max_attempts=3
    response_file="$(mktemp)"

    while [ "$attempt" -le "$max_attempts" ]; do
        if metrics=$(curl -q -sS \
            --connect-timeout "$CURL_CONNECT_TIMEOUT" \
            --max-time "$CURL_MAX_TIME" \
            -o "$response_file" \
            -w "%{http_code} %{size_request} %{time_pretransfer}" \
            -X "$method" \
            "$API_URL$path" \
            "$@" <<< "$form_data"); then
            HTTP_CODE="${metrics%% *}"
            RESPONSE_BODY="$(cat "$response_file")"
            rm -f "$response_file"
            return 0
        else
            curl_status=$?
        fi

        read -r HTTP_CODE bytes_sent transfer_ready_at <<< "$metrics"
        if [ "$attempt" -eq "$max_attempts" ] || ! can_retry_request "$method" "$curl_status" "$HTTP_CODE" "$bytes_sent" "$transfer_ready_at"; then
            break
        fi

        echo "Retrying $method $path after transport error (curl $curl_status, attempt $attempt/$max_attempts)." >&2
        sleep "$attempt"
        attempt=$((attempt + 1))
    done

    rm -f "$response_file"
    echo "Error: $method $path did not complete (curl $curl_status, $attempt attempt(s))." >&2
    if [ "$method" != "GET" ] && [ "$transfer_ready_at" != "0.000000" ]; then
        echo "The server may already have applied this change. Check its state before retrying." >&2
    fi
    exit 1
}

secret_request() {
    local method="$1"
    local path="$2"
    shift 2

    request "$method" "$path" \
      -H "X-RBAC-SECRET-KEY: $RBAC_SECRET_KEY" \
      -H "Cache-Control: no-store" \
      "$@"
}

is_success_code() {
    case "$1" in
        200|201|204)
            return 0
            ;;
        *)
            return 1
            ;;
    esac
}

require_success() {
    local context="$1"

    if is_success_code "$HTTP_CODE"; then
        return 0
    fi

    echo "Error: $context failed with HTTP code $HTTP_CODE" >&2
    exit 1
}

json_contains() {
    local body="$1"
    local text="$2"

    printf "%s" "$body" | jq -e --arg text "$text" '
      [.. | strings | select(contains($text))] | length > 0
    ' >/dev/null 2>&1
}

auth_payload() {
    printf '%s' "$RBAC_SUBJECT_IDENTITY_PASSWORD" | jq -Rsc \
      --arg login "$RBAC_SUBJECT_IDENTITY_EMAIL" \
      '{ login: $login, password: . }'
}

authenticate_subject() {
    local payload
    payload="$(auth_payload)"

    request_with_form "POST" "/api/rbac/subjects/authentication/email-and-password/authentication" "$payload"

    AUTH_RESPONSE_BODY="$RESPONSE_BODY"
    AUTH_JWT_TOKEN=""
    AUTH_SUBJECT_ID=""

    if ! is_success_code "$HTTP_CODE"; then
        return 1
    fi

    AUTH_JWT_TOKEN="$(printf "%s" "$AUTH_RESPONSE_BODY" | jq -r '.data.jwt // empty')"

    if [ -z "$AUTH_JWT_TOKEN" ]; then
        echo "Error: Could not extract JWT token after authentication" >&2
        exit 1
    fi

    request "GET" "/api/rbac/subjects/authentication/me" \
      -H "Authorization: Bearer $AUTH_JWT_TOKEN" \
      -H "Cache-Control: no-store"
    require_success "Fetching authenticated subject"

    AUTH_SUBJECT_ID="$(printf "%s" "$RESPONSE_BODY" | jq -r '
      .data | select(.authenticated == true) | .id // empty
    ')"

    if [ -z "$AUTH_SUBJECT_ID" ]; then
        echo "Error: Could not extract subject ID after authentication" >&2
        exit 1
    fi

    return 0
}

load_admin_role() {
    echo "Fetching RBAC admin role..."
    secret_request "GET" "/api/rbac/roles"
    require_success "Fetching RBAC roles"

    ADMIN_ROLE_ID="$(printf "%s" "$RESPONSE_BODY" | jq -r '
      first(.data[]? | select(.slug == "admin") | .id) // empty
    ')"

    if [ -z "$ADMIN_ROLE_ID" ]; then
        echo "Error: Could not find admin role ID" >&2
        exit 1
    fi

    echo "Admin Role ID: $ADMIN_ROLE_ID"
}

load_identity() {
    local email
    email="$(jq -nr --arg email "$RBAC_SUBJECT_IDENTITY_EMAIL" '
      $email | gsub("^\\s+|\\s+$"; "") | ascii_downcase
    ')"

    secret_request "GET" "/api/rbac/identities"
    require_success "Fetching RBAC identities"

    local identity_count
    identity_count="$(printf "%s" "$RESPONSE_BODY" | jq -r --arg email "$email" '
      [
        .data[]?
        | select((.email // "" | ascii_downcase) == $email)
        | select((.provider // "") == "email_and_password")
      ]
      | length
    ')"

    if [ "$identity_count" -gt 1 ]; then
        echo "Error: Multiple email_and_password identities found for $RBAC_SUBJECT_IDENTITY_EMAIL" >&2
        echo "This is ambiguous; cleanup duplicate identities before continuing." >&2
        exit 1
    fi

    IDENTITY_ID="$(printf "%s" "$RESPONSE_BODY" | jq -r --arg email "$email" '
      first(
        .data[]?
        | select((.email // "" | ascii_downcase) == $email)
        | select((.provider // "") == "email_and_password")
        | .id
      ) // empty
    ')"
}

create_subject_for_identity() {
    echo "Creating missing RBAC subject for existing identity..."

    local subject_payload
    subject_payload="$(jq -n -c '{ variant: "default" }')"

    secret_request "POST" "/api/rbac/subjects" \
      --form-string "data=$subject_payload"
    require_success "Creating RBAC subject"

    SUBJECT_ID="$(printf "%s" "$RESPONSE_BODY" | jq -r '.data.id // empty')"

    if [ -z "$SUBJECT_ID" ]; then
        echo "Error: Could not extract created subject ID" >&2
        exit 1
    fi

    local relation_payload
    relation_payload="$(jq -n -c \
      --arg identityId "$IDENTITY_ID" \
      --arg subjectId "$SUBJECT_ID" \
      '{ identityId: $identityId, subjectId: $subjectId }')"

    secret_request "POST" "/api/rbac/subjects-to-identities/find-or-create" \
      --form-string "data=$relation_payload"
    require_success "Creating subject-to-identity relation"
}

load_subject_for_identity() {
    SUBJECT_ID=""

    secret_request "GET" "/api/rbac/subjects-to-identities"
    require_success "Fetching subjects-to-identities"

    SUBJECT_ID="$(printf "%s" "$RESPONSE_BODY" | jq -r --arg identityId "$IDENTITY_ID" '
      first(.data[]? | select(.identityId == $identityId) | .subjectId) // empty
    ')"
}

read_registration_code() (
    tty_mode="$(stty -g)" || exit 1
    trap 'stty "$tty_mode"' EXIT
    trap 'exit 1' HUP INT TERM
    stty -echo || exit 1

    printf 'Enter the six-digit registration code from your mailbox: ' >&2
    if ! IFS= read -r code; then
        printf '\n' >&2
        exit 1
    fi
    printf '\n' >&2
    printf '%s' "$code"
)

register_identity() {
    if [ ! -t 0 ]; then
        echo "Error: Creating the first administrator requires a terminal and access to the configured mailbox." >&2
        echo "For unattended runs, configure an account that has already completed registration." >&2
        exit 1
    fi

    local path="/api/rbac/subjects/authentication/email-and-password/registration"
    local payload challenge_id code
    payload="$(jq -nc --arg login "$RBAC_SUBJECT_IDENTITY_EMAIL" '{ login: $login }')"
    request_with_form "POST" "$path/code" "$payload"
    if [ "$HTTP_CODE" != "202" ]; then
        echo "Error: Could not send the administrator registration code (HTTP $HTTP_CODE). Check registration permissions and email delivery." >&2
        exit 1
    fi

    if ! challenge_id="$(jq -er '.data.challengeId | strings | select(length > 0)' <<< "$RESPONSE_BODY")"; then
        echo "Error: The registration code request returned no challenge ID." >&2
        exit 1
    fi

    if ! code="$(read_registration_code)"; then
        echo "Error: No registration code was entered." >&2
        exit 1
    fi
    if [[ ! "$code" =~ ^[0-9]{6}$ ]]; then
        echo "Error: The registration code must contain six digits." >&2
        exit 1
    fi

    payload="$(printf '%s\0%s' "$RBAC_SUBJECT_IDENTITY_PASSWORD" "$code" | jq -Rsc \
      --arg login "$RBAC_SUBJECT_IDENTITY_EMAIL" \
      --arg challengeId "$challenge_id" '
        split("\u0000") | { login: $login, challengeId: $challengeId, password: .[0], code: .[1] }
      ')"
    unset code
    request_with_form "POST" "$path" "$payload"
    unset payload

    if [ "$HTTP_CODE" = "201" ]; then
        return 0
    fi

    local registration_http_code="$HTTP_CODE"
    load_identity

    if [ -n "$IDENTITY_ID" ]; then
        echo "The Identity now exists. Checking its owner by signing in..."
        return 0
    fi

    echo "Error: Registration failed with HTTP code $registration_http_code" >&2
    exit 1
}

verify_identity_owner() {
    if [ -z "$SUBJECT_ID" ] || [ "$AUTH_SUBJECT_ID" != "$SUBJECT_ID" ]; then
        echo "Error: The authenticated Subject does not own the configured Identity." >&2
        exit 1
    fi
    echo "Authenticated subject ID: $SUBJECT_ID"
}

ensure_identity_and_subject() {
    load_identity

    if [ -z "$IDENTITY_ID" ]; then
        register_identity
        load_identity
    fi

    if [ -z "$IDENTITY_ID" ]; then
        echo "Error: Could not find or create identity for $RBAC_SUBJECT_IDENTITY_EMAIL" >&2
        exit 1
    fi

    echo "Identity ID: $IDENTITY_ID"

    load_subject_for_identity

    if authenticate_subject; then
        verify_identity_owner
        return 0
    fi

    if json_contains "$AUTH_RESPONSE_BODY" "No authentications subjects associated"; then
        if [ -z "$SUBJECT_ID" ]; then
            create_subject_for_identity
        fi

        if authenticate_subject; then
            verify_identity_owner
            return 0
        fi
    fi

    echo "Error: Existing identity could not authenticate with the provided password." >&2
    echo "The script will not create another login for this email." >&2
    echo "Auth HTTP code: $HTTP_CODE" >&2
    exit 1
}

ensure_admin_role_for_subject() {
    echo "Ensuring admin role for subject: $SUBJECT_ID"

    secret_request "GET" "/api/rbac/subjects-to-roles"
    require_success "Fetching subjects-to-roles"

    local admin_relation_id
    admin_relation_id="$(printf "%s" "$RESPONSE_BODY" | jq -r \
      --arg subjectId "$SUBJECT_ID" \
      --arg adminRoleId "$ADMIN_ROLE_ID" '
      first(.data[]? | select(.subjectId == $subjectId and .roleId == $adminRoleId) | .id) // empty
    ')"

    if [ -n "$admin_relation_id" ]; then
        echo "Admin role is already assigned."
        return 0
    fi

    local relation_payload
    relation_payload="$(jq -n -c \
      --arg subjectId "$SUBJECT_ID" \
      --arg roleId "$ADMIN_ROLE_ID" \
      '{ subjectId: $subjectId, roleId: $roleId }')"

    echo "Creating admin subject-to-role relation..."
    secret_request "POST" "/api/rbac/subjects-to-roles/find-or-create" \
      --form-string "data=$relation_payload"
    require_success "Creating admin subject-to-role relation"
}

verify_final_state() {
    echo "Verifying final authentication and admin role..."

    if ! authenticate_subject; then
        echo "Error: Final authentication failed with HTTP code $HTTP_CODE" >&2
        exit 1
    fi

    if [ "$AUTH_SUBJECT_ID" != "$SUBJECT_ID" ]; then
        echo "Error: Final authenticated subject does not match repaired subject" >&2
        echo "Expected subject ID: $SUBJECT_ID" >&2
        echo "Actual subject ID: $AUTH_SUBJECT_ID" >&2
        exit 1
    fi

    secret_request "GET" "/api/rbac/subjects-to-roles"
    require_success "Verifying subjects-to-roles"

    local has_admin_role
    has_admin_role="$(printf "%s" "$RESPONSE_BODY" | jq -r \
      --arg subjectId "$SUBJECT_ID" \
      --arg adminRoleId "$ADMIN_ROLE_ID" '
      any(.data[]?; .subjectId == $subjectId and .roleId == $adminRoleId)
    ')"

    if [ "$has_admin_role" != "true" ]; then
        echo "Error: Final admin role verification failed for subject $SUBJECT_ID" >&2
        exit 1
    fi
}

echo "Ensuring RBAC admin subject for email: $RBAC_SUBJECT_IDENTITY_EMAIL"
echo "API URL: $API_URL"

echo "Checking RBAC secret key..."
secret_request "GET" "/api/rbac/subjects/authentication/is-authorized"
require_success "RBAC secret preflight"

load_admin_role
ensure_identity_and_subject
ensure_admin_role_for_subject
verify_final_state

echo "OK: $RBAC_SUBJECT_IDENTITY_EMAIL has admin role on subject $SUBJECT_ID"
