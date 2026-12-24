#!/bin/bash
set +x
. ./get_environment_type.sh
. ./first_admin_credentials.sh || exit 1

prepare_first_admin_credentials up "${1:-}" || exit 1
get_environment_type $1

. ./get_env.sh
load_indexnow_key "$BASH_SOURCE" || exit 1
load_host_revalidation_secret "$BASH_SOURCE" || exit 1

./create_inventory.sh || exit 1

./server.sh up $ENVIRONMENT_TYPE && \
    ./aws.sh up $ENVIRONMENT_TYPE && \
    ./certbot.sh up $ENVIRONMENT_TYPE && \
    ./traefik.sh up $ENVIRONMENT_TYPE && \
    ./portainer.sh up $ENVIRONMENT_TYPE && \
    ./postgres.sh up $ENVIRONMENT_TYPE && \
    ./redis.sh up $ENVIRONMENT_TYPE && \
    ./llm.sh up $ENVIRONMENT_TYPE && \
    with_first_admin_credentials ./api.sh up $ENVIRONMENT_TYPE && \
    ./mcp.sh up $ENVIRONMENT_TYPE && \
    ./telegram.sh up $ENVIRONMENT_TYPE && \
    ./host.sh up $ENVIRONMENT_TYPE
