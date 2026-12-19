#!/bin/bash

# Ansible exports its own allowlist. Only these two other child processes
# may inherit the installation pair: the validator and the API deployer.
with_first_admin_credentials() (
    export RBAC_SUBJECT_IDENTITY_EMAIL RBAC_SUBJECT_IDENTITY_PASSWORD
    export SPS_FIRST_ADMIN_ENVIRONMENT SPS_FIRST_ADMIN_RUN
    "$@"
)

prepare_first_admin_credentials() {
    export -n RBAC_SUBJECT_IDENTITY_EMAIL RBAC_SUBJECT_IDENTITY_PASSWORD
    export -n SPS_FIRST_ADMIN_ENVIRONMENT SPS_FIRST_ADMIN_RUN
    if [ -z "${SPS_FIRST_ADMIN_ENVIRONMENT:-}${SPS_FIRST_ADMIN_RUN:-}${RBAC_SUBJECT_IDENTITY_EMAIL:-}${RBAC_SUBJECT_IDENTITY_PASSWORD:-}" ]; then
        return 0
    fi
    case "$1:${SPS_FIRST_ADMIN_ENVIRONMENT:-}:${2:-}" in
        up:production:|up:preview:PREVIEW) ;;
        *)
            echo "First administrator deployment environment does not match the selected installation." >&2
            return 1
            ;;
    esac
    with_first_admin_credentials node ./api/first-admin.mjs validate
}
