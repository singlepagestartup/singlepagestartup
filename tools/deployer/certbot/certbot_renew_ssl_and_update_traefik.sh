#!/bin/bash
set -eu

# A partial renewal can leave new certificates ready for other routes.
status=0
certbot renew --webroot -w /home/code/certbot --quiet || status=$?
if [ "$status" -ne 0 ]; then
    echo "Certbot renewal failed (exit $status). Checking the available certificates." >&2
fi
python3 /usr/local/lib/traefik-certificates/sync_certificates.py
exit "$status"
