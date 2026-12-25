# SPS deployer

The deployer provisions a Linux host with Ansible and deploys SPS services to a
Docker Swarm. AWS Lightsail is supported through the same playbooks as other
Ubuntu hosts.

## AWS Lightsail requirements

- Use an Ubuntu 22.04 or 24.04 instance.
- Use an x86_64 instance for a full SPS deployment. The current GitHub Actions
  image workflow publishes an image for the runner architecture only; ARM64
  instances require SPS images to be published as multi-platform images first.
- Attach a static IP address to the instance.
- Allow inbound TCP ports `22`, `80`, and `443` in the Lightsail firewall.
- Download the private key for the instance and restrict its permissions:

  ```bash
  chmod 400 ~/Downloads/LightsailDefaultKey.pem
  ```

Create the Lightsail instance, attach its static IP, configure the firewall
and add your DNS zone to Cloudflare before running the deployer.

## Local deployment with an SSH key

Run deployer commands from `tools/deployer` because the service scripts load
their environment files relative to that directory:

```bash
cd tools/deployer
cp .env.example .env
```

Configure these values in `.env`:

```dotenv
ANSIBLE_HOST=203.0.113.10
ANSIBLE_PORT=22
ANSIBLE_USER=ubuntu
ANSIBLE_PRIVATE_KEY_FILE=/absolute/path/to/LightsailDefaultKey.pem
ANSIBLE_PRIVATE_KEY_BASE64=
ANSIBLE_PASSWORD=
```

Generate the inventory and verify SSH access before provisioning:

```bash
./create_inventory.sh
ansible all -m ping
```

Inventory generation restricts the configured private key to mode `0600`,
which is accepted by OpenSSH and prevents accidental group or public access.

The first connection records the server's host key in `~/.ssh/known_hosts`
(`StrictHostKeyChecking=accept-new`), and every later connection must present
the same key; a changed key stops the connection with key and password
authentication alike. After rebuilding a server on the same address, remove its
old entry before deploying:

```bash
ssh-keygen -R 203.0.113.10
# when ANSIBLE_PORT is not 22
ssh-keygen -R '[203.0.113.10]:2222'
```

Then provision the server and deploy all configured services:

```bash
./up.sh
```

To provision only the server prerequisites without deploying the application
services, run `./server.sh up` instead.

Password authentication remains available for other providers by leaving both
private-key variables empty and setting `ANSIBLE_PASSWORD`.

## MCP client configuration

When MCP deployment succeeds, `mcp.sh up` exports a public connection bundle
for OpenCode, Claude Code, Codex, Cursor and VS Code/Copilot under
`.artifacts/mcp-client-configs/<client>`. `MCP_CLIENT_CONFIG_OUTPUT_DIR` selects another
directory, including the GitHub Actions artifact location. Active client files
in the checkout remain unchanged.

The connector name uses the checkout's `origin` repository and the environment:
`<repo-name>-production` or `<repo-name>-preview`. `--repo-name` overrides the
name; deployment repository settings are a fallback when Git context is absent.
The endpoint uses the deployment's actual domain and subdomain.

The deployer validates bundle generation with `--check-clients` before DNS,
image or MCP playbook operations, then writes the bundle after deployment and
GitHub metadata updates succeed. A failed deployment, `mcp.sh down` or a skipped
MCP image does not generate the bundle.

`up.sh` and root `create_env.sh` do not generate client connections. Developers
configure them explicitly after setting their own MCP endpoint. Client
generation runs on Bun 1.4.4 without installing dependencies or logging in.

Use `MCP_CLIENT_OPENCODE_VERSION=auto` to preserve the project's existing
OpenCode format. A new configuration uses the installed client's version, or
V2 when detection is unavailable. `1` and `2` select a new file's format
explicitly. Regenerate without provisioning a server:

```bash
# From the repository root:
npm run mcp:clients:generate -- --client codex
```

GitHub Actions saves an `mcp-client-configs` artifact with public connector
entries after successful MCP deployment. The export excludes existing client
settings and credentials. Local deployment and CI both export a bundle without
changing active client files. `npm run mcp:clients:generate -- --client <client>` explicitly updates that
client's ignored local files; shared `*.example` defaults remain in Git.
Each client still needs the user's OAuth login. See the
[client formats and authentication commands](../../apps/mcp/README.md#generated-project-client-configs).

## Verify a production website in Google, Bing and Yandex

Sign in to each service as the website owner and add the public site once.
The deployer publishes the DNS records in the active Cloudflare zone using
`ROOT_CLOUDFLARE_ACCOUNT_EMAIL` and `ROOT_CLOUDFLARE_ACCOUNT_API_KEY`.
It needs no credentials for the three webmaster accounts.

1. In [Google Search Console](https://search.google.com/search-console), add
   a Domain property such as `example.com`. Choose [manual TXT verification](https://support.google.com/webmasters/answer/9008080)
   and copy the full value, including `google-site-verification=`.
2. In [Bing Webmaster Tools](https://www.bing.com/webmasters/), add the HTTPS
   URL manually. Choose [Add CNAME record to DNS](https://www.bing.com/webmasters/help/add-and-verify-site-12184f8b).
   Copy the record name and target. If Bing shows only a code for the root
   domain, append the zone name once to form the full name.
3. In [Yandex Webmaster](https://webmaster.yandex.com/), add the HTTPS URL
   and choose [DNS TXT verification](https://yandex.ru/support/webmaster/ru/service/rights).
   Copy the full value, including the space after the colon.

Replace the example domain and codes in `tools/deployer/.env`. Use full DNS
names without a scheme, path or trailing dot. Enter the zone name for `@`.
Keep values on one line without surrounding quotes. Leave both fields of an
unused service empty.

```dotenv
DOMAIN=example.com
HOST_SERVICE_SUBDOMAIN=
GOOGLE_SEARCH_CONSOLE_TXT_NAME=example.com
GOOGLE_SEARCH_CONSOLE_TXT_VALUE=google-site-verification=<google-code>
BING_WEBMASTER_CNAME_NAME=<bing-code>.example.com
BING_WEBMASTER_CNAME_TARGET=verify.bing.com
YANDEX_WEBMASTER_TXT_NAME=example.com
YANDEX_WEBMASTER_TXT_VALUE=yandex-verification: <yandex-code>
```

For `https://www.example.com/`, set `HOST_SERVICE_SUBDOMAIN=www`.
The [Google Domain property](https://support.google.com/webmasters/answer/34592)
covers the whole zone, so use `example.com` only if authorized to verify it.
Yandex checks `www.example.com` separately. Use the exact name shown by Bing.

Run `./host.sh up` as part of the production deployment. For GitHub Actions,
run `./github.sh up` to synchronize the six public variables before deploying
via `ansible-up`. Preview and image-only releases skip verification.
With no configured pairs, Host skips this step entirely.

When adding a deployment setting, trace its name from
[`github_deployer.sh`](github_deployer.sh) through both the step's `env`
and the `settings` array in [the Ansible workflow](../../.github/workflows/ansible.yml).
Check the production and preview steps separately. A variable can be present
in GitHub and still be missing from the settings sent to the server.

The report distinguishes a Cloudflare write from a record visible in public
DNS. Two TXT records can share a name with mail and other verification
records. The Bing CNAME must stay [DNS only](https://developers.cloudflare.com/dns/proxy-status/use-cases/#domain-verification).
If a record conflicts, review it in Cloudflare. The deployer leaves it in
place and checks the other services. If publication is pending, check again
after DNS caches refresh. When a CNAME stays hidden, check whether the zone
[flattens all CNAMEs](https://developers.cloudflare.com/dns/cname-flattening/).

```bash
dig +short TXT example.com
dig +short CNAME '<bing-code>.example.com'
```

Once the expected answer appears, select **Verify** in that account.
Check the reported `/robots.txt` link and `/sitemap.xml` response. Submit
the public sitemap URL in each dashboard if it is missing. A DNS response
alone does not confirm ownership or indexing.

Clearing a pair and synchronizing again removes its Actions variables.
Neither clearing the settings nor taking Host down removes verification
records. Review old challenges in Cloudflare when access changes.

## IndexNow in Host settings

SPS can notify [IndexNow](https://www.indexnow.org/documentation) directly.
The public key proves that you control the site. SPS needs no webmaster API
credentials or paid subscription. Use **one** sender for the same changes to
avoid duplicate notifications.

1. To send from SPS, generate a key once with
   `openssl rand -hex 16`. If you already use [Ahrefs Site Audit](https://ahrefs.com/index-now),
   open **Site Audit settings → Crawl settings → IndexNow**, generate or copy
   the key and use that value instead. Enter the key without the `.txt` suffix.
2. Set `INDEXNOW_KEY` in `tools/deployer/.env`. A key contains 8–128 ASCII
   letters, digits or hyphens. To check a file on a preview site, set a
   different `PREVIEW_INDEXNOW_KEY`. Leave either setting blank to disable
   its file. The preview site never submits URLs from SPS.
3. For Actions, sync production with `./github.sh up` and preview with
   `./github.sh up PREVIEW` from `tools/deployer`. Check the corresponding
   repository variables and run the matching Ansible deployment. On a
   manually provisioned project redeploy both API and Host with the new
   settings. An image update alone keeps the old environment. The API also
   needs the six DNS fields above to show the verification records.
4. Replace the domain below and set the shell variable to the same public key.
   Expect HTTP 200 without redirects, `text/plain; charset=utf-8` and a GET
   body containing only the key. If using Ahrefs, select **Recheck**.

```bash
INDEXNOW_KEY=replace-with-your-key
url="https://example.com/${INDEXNOW_KEY}.txt"
curl -fsSI "$url"
curl -fsS "$url" | cmp - <(printf '%s' "$INDEXNOW_KEY")
```

5. After publishing, or after dump, seed and the Host rollout, open the live
   article and check that the new text is visible. Go to **Admin → Settings
   → Search indexing → Check site**. Review the DNS status and key. Search
   by URL, select up to ten new or updated pages across languages and click
   **Send to IndexNow**. Open a page link to check its content. A live URL
   and matching canonical alone cannot prove that the latest edit is visible.
6. HTTP 200 means IndexNow accepted the request. HTTP 202 means it received
   the request and is checking the key. Neither response guarantees indexing.
   For 429 wait before trying again. If there was no response, delivery is
   uncertain. SPS shows the current response and retains pending changed pages for a later scan.

### Nightly IndexNow checks on production

With a configured production key, the seeded Agent `host-module-page-indexnow`
checks pages at 04:00 Moscow time (01:00 UTC). The standard image sets
`NEXT_DEPLOYMENT_ID` to the Git commit. Custom images must supply the same
unique release ID to Host and API. The Agent verifies this ID in the
public key response before sending. Without the release ID automatic submission
stays off.

The first scan establishes a baseline without submitting the sitemap. Later
scans compare the guest content and localized SEO values of the public URLs
listed by the Page service. New and changed versions are submitted after
checking the live page. Incomplete or unavailable content retains its last
known fingerprint. Accepted versions are removed from the pending list; failures
remain pending for a later scan. The API stores only the latest fingerprints
and scan state in PostgreSQL.

Use **Admin → Settings → Search indexing** to run a discovery scan, review
its status and send selected pages before the next nightly run. A manual
submission records the accepted fingerprint, so the nightly run skips that
version. The API writes `indexnow.scan.complete` or `indexnow.scan.failed`
with the latest scan totals and error, if any.

SPS sends one JSON request per batch to `https://api.indexnow.org/indexnow`.
It contains the host, public key, key file URL and up to ten changed page URLs.
[Participating search engines](https://www.indexnow.org/faq) include Bing and
Yandex. Google discovers ordinary articles through links and the sitemap.
The key file is generated on request and does not need registration. Neither
mode uploads or rewrites `sitemap.xml`.

To rotate or disable the key, replace or clear the setting, sync and redeploy
both services. Verify that the previous URL no longer returns the old key.
An empty key skips the public file check. Keep submitting the sitemap in
the webmaster dashboards as described above.

## MCP discovery in DNS

Set `HOST_PUBLIC_MCP_URL=https://mcp.example.com/mcp` if this installation
deploys its MCP server at that address. Use the actual `MCP_SERVICE_SUBDOMAIN`
and `DOMAIN`. GitHub Actions reads the `HOST_PUBLIC_MCP_URL` variable for
production and `PREVIEW_HOST_PUBLIC_MCP_URL` for preview. When the setting
points to this deployment's HTTPS MCP endpoint, `./mcp.sh up` publishes an
SVCB record in the Cloudflare zone using the existing deployer credentials.
Set `PROJECT_NAME` to identify this installation's records. Use a distinct
name for each project that shares the zone.

The deployer updates its own record when the MCP subdomain changes. To withdraw
the record, clear `HOST_PUBLIC_MCP_URL` and deploy MCP again, or run
`./mcp.sh down`. The deployer identifies its records by the Cloudflare comment
`SPS MCP DNS-AID (<project-name>/<environment>)`. It keeps manually managed
records, including an equivalent SVCB record, and reports a conflict if an
existing binding advertises a different endpoint.

For manual setup, open **DNS → Records → Add record** in your Cloudflare zone.
The record for `https://mcp.example.com/mcp` in the `example.com` zone uses
these settings.

| Field    | Value                   |
| -------- | ----------------------- |
| Type     | `SVCB`                  |
| Name     | `_mcp._agents`          |
| TTL      | `1 hour` (3600 seconds) |
| Priority | `1`                     |
| Target   | `mcp.example.com.`      |
| Value    | `alpn="h2" port=443`    |

If the website uses `HOST_SERVICE_SUBDOMAIN=www`, use the name
`_mcp._agents.www` in the same `example.com` zone. The DNS-only record
publishes the MCP hostname and HTTPS port. The public server card at
`https://mcp.example.com/.well-known/mcp/server-card.json` provides the full
`/mcp` URL. Clients still authenticate via OAuth.

### DNSSEC for production discovery

The MCP deployment manages discovery and DNSSEC. Image releases leave DNS
unchanged. To apply the DNS configuration from `tools/deployer/.env` without
restarting any service, run `./mcp_dns_aid.sh present production` from
`tools/deployer`. Use the full MCP deployment to change the website hostname
or MCP target or to withdraw a record.

Publishing a local MCP endpoint enables Cloudflare signing for the entire
production zone by default. Set `MCP_DNSSEC_ENABLED=false` before deployment
to manage signing separately, and sync the setting to GitHub with the other
deployer settings. This leaves SVCB management enabled. Preview, teardown
and withdrawals never change the zone's signing settings.

Ansible checks for an existing parent DS before enabling signing on a
disabled zone. If the lookup fails, the parent already has a DS, or another
signer manages the zone, check the zone with its operator. The playbook
keeps existing keys and never disables signing.

If Cloudflare reports `pending`, the playbook prints the public DS when
available. Publish that DS through your domain registrar if it does not
handle delegation automatically. The parent zone must contain this record.
Adding a DS to the site's own zone cannot establish trust. Check the key tag,
algorithm, digest type and digest against **DNS → Settings → DNSSEC** in
Cloudflare before submitting them. Repeat the checks below after propagation.
The first answer should contain the matching DS and the second should contain
the SVCB record and the `ad` flag.

```bash
dig @1.1.1.1 +dnssec DS example.com.
dig @1.1.1.1 +dnssec TYPE64 _mcp._agents.example.com.
```

See the [Cloudflare DNSSEC setup](https://developers.cloudflare.com/dns/dnssec/#enable-dnssec)
and the [scanner's DNS-AID requirements](https://isitagentready.com/.well-known/agent-skills/dns-aid/SKILL.md).

## Infrastructure security and operations

The default production deployment keeps infrastructure services behind the
Docker Swarm network:

- provider firewall ingress is limited to TCP `22`, `80`, and `443`;
- PostgreSQL `5432`, Redis `6379`, and Portainer `9000` must not be opened;
- PostgreSQL and Redis have no public Traefik TCP routers;
- Portainer is available only through its HTTPS hostname.

The deployer does not create or modify provider or host firewall rules. Keep
SSH access available before tightening firewall policy, and verify the rules in
the provider console before each infrastructure rollout.

### PostgreSQL and Redis administration

Connect to the host over SSH and run administrative tools inside the service
containers. Do not restore public database routes for routine administration.

Find the running PostgreSQL container and open `psql` with the database values
already present in its environment:

```bash
POSTGRES_CONTAINER_ID="$(
  docker ps \
    --filter label=com.docker.swarm.service.name=postgres_postgres \
    --format '{{.ID}}' \
  | head -n 1
)"
docker exec -it "$POSTGRES_CONTAINER_ID" /bin/sh
psql --username "$POSTGRES_USER" --dbname "$POSTGRES_DB"
```

Find the running Redis container and use its protected environment value
through `REDISCLI_AUTH`. Do not place the password directly in a command-line
argument or log:

```bash
REDIS_CONTAINER_ID="$(
  docker ps \
    --filter label=com.docker.swarm.service.name=redis_redis \
    --format '{{.ID}}' \
  | head -n 1
)"
docker exec -it "$REDIS_CONTAINER_ID" /bin/sh
REDISCLI_AUTH="$REDIS_PASSWORD" redis-cli -p "${REDIS_PORT:-6379}"
```

`REDIS_PASSWORD` is the single deployment credential. The Redis stack consumes
it as `requirepass`, while API and MCP receive the same protected value as
`KV_PASSWORD`. Keep both production and preview secrets populated and deploy
Redis, API, and MCP as one coordinated rollout when the credential changes.
If Redis is recreated separately, restart its existing clients before testing:

```bash
docker service update --force api_api
docker service update --force mcp_mcp
```

Redis contains OAuth registrations as well as cache entries. Use
`REDIS_MAXMEMORY_POLICY=volatile-lru` in `tools/deployer/.env` (or
`apps/redis/.env` locally). Existing files may still contain `allkeys-lru`, which
can delete a connected application's registration when Redis reaches its memory
limit. Actions accepts `REDIS_MAXMEMORY` and `REDIS_MAXMEMORY_POLICY` secrets
(with the `PREVIEW_` prefix for preview); empty values use `256mb` and
`volatile-lru`. Deploy the Redis stack after changing the value, then verify inside the
protected `redis-cli` session:

```text
CONFIG GET maxmemory-policy
CONFIG GET dir
INFO persistence
```

Expect `volatile-lru`, `/data`, and no persistence errors. Keep `redis_data`
when updating Redis. The default RDB snapshot preserves state on a graceful
stop; an abrupt host failure can lose changes since the last snapshot. For AOF,
follow [Redis's live conversion instructions](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/#how-i-can-switch-to-aof-if-im-currently-using-dumprdb-snapshots)
before changing startup configuration on an existing instance.
`volatile-lru` preserves keys without TTL, including completed OAuth registrations;
it can evict expiring tokens and require users to sign in again. Monitor Redis
memory: if persistent data alone reaches the limit, writes fail until capacity
is added or unused records are deliberately removed. Never run `FLUSHDB` or
`FLUSHALL` as an application cache reset.

### PostgreSQL roles

The PostgreSQL stack holds two roles:

- `POSTGRES_USER`, the superuser the image creates on the first start of an
  empty `/home/code/postgres_data`. Only the stack receives it, and the
  administration commands above use it.
- `DATABASE_USERNAME`, the role the API connects as, for its requests and for
  the migrations and seed it runs at start. It owns `DATABASE_NAME` and
  everything the migrations create in it. It cannot run programs through
  `COPY ... PROGRAM`, read server files, create databases or roles, or change
  objects it does not own.

On that first start the image runs `apps/db/create_application_role.sh`, which
the PostgreSQL playbook copies to `/home/code/create_application_role.sh` and
the stack mounts into `/docker-entrypoint-initdb.d`. The script creates the
`vector` extension, which only a superuser may create, and the application
role. `apps/db` mounts the same script for local development, where
`apps/db/create_env.sh` writes `POSTGRES_USER=postgres` and the repository name
as `DATABASE_USERNAME`. For a repository named `postgres` or starting with
`pg_`, local bootstrap prefixes the login with `sps_`, for example `sps_postgres`.

Ansible installs `/home/code/docker-compose.postgres.yaml` with owner and group
`root:root` and mode `0600`. Reapplying the play corrects older file permissions
even when the contents match. This file contains both passwords. Configure
distinct passwords for the administrator and the application.

PostgreSQL and API deployment require both credential pairs. The API will
not start and the migration command will not run if the actual database
session is privileged or has role memberships. An existing volume still
needs the [ownership move](#moving-an-existing-installation-to-the-application-role)
before switching the API. The application remains the owner of its database:
it can change or delete application data.

The deployer passes database and RBAC credentials to Ansible through the
controller process environment. In a service script, `. ./ansible_vars.sh` loads
`ansible_with_vars`. The call names the playbook and its variables; Ansible
reads their values from the environment. GitHub and Portainer helpers read their input
from stdin. Their arguments contain no credential values. Use a trusted
controller account: root, Docker administrators and processes running as that
account can still access deployment credentials.

### Deploy a full seed snapshot

Run `npx nx run api:db:dump` from the repository root on the source machine.
The full snapshot contains private records, deletion timestamps and file
objects. Keep it outside the checkout, Docker build context and public file
storage. Each entity's `repository.dump.active` and `repository.seed.active`
settings control export and import independently.

On the deployment controller, `./api.sh up` and `./up.sh` look for
`~/.local/state/sps/<DATABASE_NAME>/snapshot`. They use the full snapshot
when the manifest source matches `SNAPSHOT_SOURCE`, which defaults to
`DATABASE_NAME`. To deploy a snapshot from another source, provide its
absolute path and the source name from its manifest. Set
`SEED_SNAPSHOT_RELEASE` to the UUID printed by the dump command to pin
a specific release.

```bash
cd tools/deployer
DUMP_SNAPSHOT_DIR="$HOME/.local/state/sps/catalog/snapshot" \
SNAPSHOT_SOURCE=catalog \
SEED_SNAPSHOT_RELEASE=542f1f74-c7a9-4906-8adc-f1bc25c9237d \
./api.sh up
```

The controller reads these settings from the shell or `tools/deployer/.env`.
An absent default directory with no snapshot settings selects the image's
public seed. An explicit selection requires a complete snapshot. A missing
file, unexpected source, checksum failure or release mismatch stops deployment.
On a CI runner, provide the directory through a private transfer before
running Ansible. Never commit the snapshot or publish it as a build artifact.

Ansible checks the archive on each manager and publishes it under
`/var/lib/sps/snapshots/<API_SERVICE_NAME>/<release>`. The API and first
administrator job mount only that release at `/run/sps/seed-snapshot` in
read-only mode. Both receive `SEED_SNAPSHOT_DIR` and
`SEED_SNAPSHOT_RELEASE` through the API environment. The importer uses
one source per run. It stops on conflicting versions or unresolved references.
Resolve the conflict on the source or receiver before retrying.

An ordinary deletion reaches other installations in the next full snapshot.
Older public JSON without `deletedAt` cannot restore a deleted record.
`destroy` removes data only on the installation where it runs. Perform any
required permanent deletion separately on each installation. Retain the
mounted release while a service or rollback needs it. Include old snapshot
directories and backups in your data retention and removal procedures.

### Local database dump

Run `./apps/db/dump.sh` from the repository root to back up this checkout's
running Compose `db` service. It uses the application login and writes a custom
PostgreSQL archive to `apps/db/db_backups/`. Set `DATABASE_BACKUP_DIRECTORY` to
an absolute path to choose another directory. These private backups are excluded
from Git and Docker builds. A Git commit does not start a backup.

### Nightly database dumps

`./server.sh up` installs `/home/code/create_db_dump.sh` and a root cron job
that runs it at 00:00 server time. The script uses password authentication over TCP on the container network
as `DATABASE_USERNAME` inside the PostgreSQL container. It writes a custom
`pg_dump` archive to `/home/code/db_backups/<DATABASE_NAME>_<dd-mm-yyyy>.dump`.
The archive contains application objects and data. The target bootstrap installs
`vector`; backup and restore omit object grants. Reapply any project-specific
access grants separately from reviewed configuration after recovery.

A dump contains application data including identities and subjects. It preserves
the diagnostics schema and excludes all rows in `sps_diagnostics`, including
error events and delivery and cleanup checkpoints. The directory is
`0700` and each dump `0600`, both owned by root, and the script also tightens
dumps that an earlier version left readable. A new dump replaces nothing until
`pg_dump` succeeds, and only then are dumps older than
`DATABASE_BACKUP_RETENTION_DAYS` deleted (default `14`; `0` keeps every dump).
Set the retention to 1–9 decimal digits, including `0` to disable pruning.
GitHub Actions uses `DATABASE_BACKUP_RETENTION_DAYS` for production and
`PREVIEW_DATABASE_BACKUP_RETENTION_DAYS` for preview. Ansible checks the value
before editing root's crontab. The cron environment holds the normalized
number and the scheduled command always invokes the same script.
The job appends its output to `/home/code/create_db_dump.log`. Run
`./server.sh up` on an existing server to install the script, the directory
mode and the cron entry. Files that the earlier host-side script left in the
directory are usually empty, because that script could not reach the database.

Keep a copy off the database host for recovery after host loss. To restore:

1. Prepare a separate, empty SPS PostgreSQL container with its own volume and
   both credential pairs. Let the bootstrap install `vector`. Do not connect
   the API or run migrations yet.
2. On the host holding the backup, name the **target** container explicitly:

   ```bash
   /home/code/restore_db_dump.sh "$TARGET_CONTAINER_ID" < "$BACKUP_FILE"
   ```

3. Check the exit status, a known row, sequence values and the application
   schema on the target. Start the API against it only after those checks.
   Redeploy the API stack to restore the diagnostics delivery grant and start
   the collector against the empty index. Review its coverage start time.

The restore connects as the target application login. `pg_restore` ignores
original ownership and grants, and rolls back the transaction on the first
error. A populated target is refused. A dump can run source-defined SQL
during restore. Use a trusted backup; inspect an unfamiliar archive in a
disposable, isolated environment. Earlier plain SQL dumps cannot be used by
this command. If the source is available, take a new archive. Otherwise keep
the original untouched and plan an isolated recovery; do not replay it as the
database administrator. See [PostgreSQL's pg_restore documentation](https://www.postgresql.org/docs/17/app-pgrestore.html).

### Generating deployment secrets

Every `X`-placeholder credential in `tools/deployer/.env.example` is operator
supplied. The deployer generates nothing; it only transports what it is given.
Produce each one with a cryptographic source and paste the result:

```bash
openssl rand -hex 32
```

That applies to `RBAC_SECRET_KEY`, `RBAC_JWT_SECRET`,
`RBAC_COOKIE_SESSION_SECRET`, `MCP_SERVICE_INTERNAL_TOKEN_EXCHANGE_SECRET`,
`HOST_SERVICE_REVALIDATION_SECRET`, `POSTGRES_PASSWORD`, `DATABASE_PASSWORD`,
`REDIS_PASSWORD`, `TRAEFIK_PASSWORD` and `PORTAINER_PASSWORD`. Do not copy these
values out of a locally bootstrapped `apps/api/.env` into a deployment; generate
fresh ones for each environment, and keep production and `PREVIEW_` sets distinct.

The API refuses to start on a secret it can recognize as guessable. Its
`API_SECRET_STRENGTH` variable defaults to `enforce`, which stops the process
when `RBAC_SECRET_KEY` or `RBAC_JWT_SECRET` is absent or carries the shape of the
generator described below. `API_SECRET_STRENGTH=report` logs the same findings
and starts anyway; it exists for a deployment that cannot rotate in the same
maintenance window, and leaving it set is an explicit decision to keep running
on an authorization bypass that can be found offline. The report names keys and
verdicts only, never a value.

The API deployment uses `API_ERROR_DETAILS=brief`. The client can give the
operator its request ID to locate the incident in the private server journal.
See [Finding an API error](#finding-an-api-error).

The Telegram and MCP services run the same check when they start. They stop on
a legacy `RBAC_SECRET_KEY` or `RBAC_JWT_SECRET` and report a short or legacy
value of their other secrets. A secret a service does not hold is not a finding:
each refuses the operation that needs it. `TELEGRAM_SECRET_STRENGTH=report` and
`MCP_SECRET_STRENGTH=report` start them anyway, with the same consequence as
`API_SECRET_STRENGTH=report`.

### Rotating the secrets of a deployment that already bootstrapped

Until this change, the bootstrap scripts derived every generated credential from
the shell `$RANDOM` variable, which has about fifteen bits of entropy, and wrote
a fixed administrator password. Upgrading does not fix an installation that
already ran them: `apps/api/create_env.sh`, `apps/db/create_env.sh` and
`apps/redis/create_env.sh` all exit early when their `.env` file exists, so a
project that syncs and redeploys still runs on the old values. **The values have
to be rotated by hand.**

On a developer checkout whose data is disposable: stop the `apps/db` and
`apps/redis` stacks, move aside `apps/api/.env`, `apps/db/.env`,
`apps/redis/.env`, `apps/mcp/.env` and `apps/telegram/.env`, remove
`apps/db/db_data` and `apps/redis/redis_data`, then run `./create_env.sh`.
Set an administrator email you control and an initial password in
`apps/api/.env`. Run `./up.sh` from the repository root and start the API. The command writes the account before the first HTTP request.
Copy the administrator password from
`apps/api/.env` into `.agents/.env` as
`API_RBAC_SUBJECT_IDENTITY_PASSWORD` if browser tests are run. Keep the data
instead by rotating value by value, as below.

On a deployment that must keep its data, rotate in this order. The two token
secrets end every session, so plan the window.

| Value                                        | What to do                                                                                                                                                                         | Effect                                                                                                                                      |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `POSTGRES_PASSWORD`                          | run `ALTER ROLE "<POSTGRES_USER>" WITH PASSWORD '<new>';` inside the running PostgreSQL container, then update `tools/deployer/.env` and the GitHub secret and redeploy PostgreSQL | Application traffic uses a separate login. Editing the image environment alone does not change the password of an existing role.            |
| `DATABASE_PASSWORD`                          | update the deployer and GitHub values, pause writers and run `./postgres.sh migrate-role` as in the procedure below, then deploy the API and restore its replica count             | the API cannot open new connections between the script and its redeploy                                                                     |
| `REDIS_PASSWORD`                             | follow the coordinated procedure above: update the secret, deploy Redis, API and MCP as one rollout, then force-update `api_api` and `mcp_mcp`                                     | cache and KV unavailable for the window                                                                                                     |
| `RBAC_JWT_SECRET`                            | rotate in `tools/deployer/.env` and in the GitHub secrets, then deploy API, Telegram and MCP together                                                                              | every access and refresh token is invalidated. It also rotates the MCP OAuth signing key, because the MCP template falls back to this value |
| `RBAC_SECRET_KEY`                            | rotate in `tools/deployer/.env` and in the GitHub secrets, then deploy API, Telegram and MCP                                                                                       | this is the full authorization bypass. Only the X-RBAC-SECRET-KEY header grants operator access                                             |
| `MCP_SERVICE_INTERNAL_TOKEN_EXCHANGE_SECRET` | rotate and deploy API and MCP together                                                                                                                                             | the API-to-MCP exchange fails until both sides match                                                                                        |
| `HOST_SERVICE_REVALIDATION_SECRET`           | rotate in `tools/deployer/.env` and in the GitHub secrets, then deploy API and host together                                                                                       | the Host rejects invalidation until both sides match and the outbox retries pending batches                                                 |
| `RBAC_COOKIE_SESSION_SECRET`                 | rotate for hygiene                                                                                                                                                                 | no runtime effect: nothing reads it today                                                                                                   |
| Administrator identity password              | change it through the API or the admin UI, then update `apps/api/.env` and `.agents/.env`                                                                                          | editing `.env` alone does not change the stored bcrypt hash; that value is only the bootstrap input                                         |

Five copies survive a rotation unless they are handled as well:

- **Docker images.** `.dockerignore` excludes local env files, key material
  and operator state under `tools/deployer`. It keeps example files, selected
  tracked defaults and two scripts used by `create_env.sh`. An image built from a
  bootstrapped checkout with an ignore list that lacks those rules carries the
  old values: rebuild and re-tag it, and treat tags pushed from such builds as
  carrying them. To test a change to the ignore rules, copy the rules into
  an empty build context and create harmless markers at excluded paths such
  as `apps/api/.env`, a nested `.key` file and `tools/deployer/`. Include an
  allowed `.env.example` as a control. Build a scratch image with `COPY . /`
  and inspect its contents. Only the control should survive among the markers.
- **GitHub Actions secrets.** Replace both the production and the `PREVIEW_`
  variants of the four RBAC values.
- **`tools/deployer/.env`** on the operator's own machine.
- **The server crontab.** Run `./api.sh up` to replace an older entry that
  contains credentials with the credential-free trigger.
- **An MCP service env** where `MCP_SERVICE_ALLOW_RBAC_SECRET_FALLBACK` was
  enabled and `RBAC_SECRET_KEY` added by hand. The deployer does not render the
  secret into the MCP env, so no other MCP copy exists.

Afterwards, treat the window before the rotation as one in which the old
`RBAC_SECRET_KEY` could have been guessed. Review the action log for requests
carrying `X-RBAC-SECRET-KEY` from unexpected sources, confirm the identity and
subject tables hold no account that was not created through a normal flow, and
force password resets if the deployment is public.

#### Moving an existing installation to the application role

**Run the commands below on your deployment workstation, in `tools/deployer`.**
Ansible connects to the database server named in `tools/deployer/.env`. For an
existing Swarm installation the command that changes database ownership is
`./postgres.sh migrate-role`. For a new server, use the normal `./up.sh`;
the PostgreSQL image creates the role when it initializes an empty volume.

**1. Prepare the release and credentials.** Have the new API image ready. In
`tools/deployer/.env`, keep `DATABASE_NAME` and set the following four values.
If you also deploy through GitHub Actions, set the same values in GitHub
Secrets for the target environment (preview uses the `PREVIEW_` prefix).

| Variable            | Value for the existing installation                                                 |
| ------------------- | ----------------------------------------------------------------------------------- |
| `POSTGRES_USER`     | The original database administrator, previously used as `DATABASE_USERNAME`.        |
| `POSTGRES_PASSWORD` | The current password of that administrator, previously used as `DATABASE_PASSWORD`. |
| `DATABASE_USERNAME` | A different, dedicated application login, e.g. `project_api`.                       |
| `DATABASE_PASSWORD` | A new password for that login; generate it with `openssl rand -hex 32`.             |

**2. Open a maintenance window.** Record the desired replica count of the old
API and scale it to zero. You can scale the service in Portainer or use the commands below.
The example uses the default service name `api_api`.
For a custom service name, use the name printed by the listing. Stop any
additional writers on this database. Keep PostgreSQL running. Take a verified
backup or a database-consistent provider snapshot of the existing volume
before proceeding. The new nightly dump command requires the new login and
therefore cannot supply the backup for this first move.

```bash
cd tools/deployer
./create_inventory.sh
ansible all --become -m command -a 'docker service ls --filter label=com.docker.stack.namespace=api'
ansible all --become -m command -a 'docker service scale --detach=false api_api=0'
```

**3. Move and verify the database login.** From the same directory, run:

```bash
./postgres.sh migrate-role
```

This command targets the manager hosting the running `postgres_postgres`
container. It checks the existing data directory, the maintenance window,
and the original administrator credentials before changing the stack. The credential check requires SCRAM or MD5 password authentication on the container network. It then
redeploys PostgreSQL on the **same volume**, waits for it, and runs
`/docker-entrypoint-initdb.d/create_application_role.sh` **inside the updated
container**. The last Ansible task connects over TCP with the new application
password and verifies its privileges and database ownership.

If the role transfer fails, leave the API stopped. The SQL transaction rolls
back its role, password and ownership changes. Review the reported privilege,
choose a dedicated login or correct the unsafe grant, then repeat
`./postgres.sh migrate-role`. A grant to `PUBLIC` also applies to a new login.
Review custom extensions, privileged routines, foreign servers and other
databases the login can reach when upgrading a shared cluster.

For a membership error, an administrator can list grants involving the
proposed login in `psql`:

```sql
\set app_role 'project_api'
SELECT roleid::regrole AS granted_role, member::regrole AS grantee,
       inherit_option, set_option, admin_option
FROM pg_auth_members
WHERE member = to_regrole(:'app_role') OR roleid = to_regrole(:'app_role');
```

The migration transfers ordinary application objects and preserves ownership
of extensions, security-definer routines and routines in untrusted languages.
A refusal names the affected catalog or routine when its grants need review.

**4. Bring the new API online.** After the login check succeeds, deploy the
new API, restore the recorded replica count (the example uses one), and
check its service state:

```bash
./api.sh up
ansible all --become -m command -a 'docker service scale --detach=false api_api=1'
ansible all --become -m command -a 'docker service ps api_api'
```

The new API checks its actual database login before accepting requests.
Confirm the service is healthy and read a known record through the API
before ending the maintenance window.

**Local Compose checkout.** On your workstation, stop the local API, back up
its volume, keep the original `POSTGRES_*` pair in `apps/db/.env`, and add
the new `DATABASE_USERNAME` and `DATABASE_PASSWORD`. From the repository
root, run:

```bash
cd apps/db
docker compose up -d --wait db
docker compose exec -T db /docker-entrypoint-initdb.d/create_application_role.sh
docker compose exec -T db /docker-entrypoint-initdb.d/create_application_role.sh --check-login
```

Put the same application pair in `apps/api/.env`, then restart the local API.
If PostgreSQL is still starting, wait for it to accept connections before
running the two `exec` commands.

### Agent and RBAC worker schedules

`api.sh` schedules one POST per minute to `/api/agent/agents/cron`. The
scheduler reads its operator header from `/root/.sps-agent-cron-header` (mode
`0600`). Custom schedulers for this route must also send the API operator
credential in `X-RBAC-SECRET-KEY`. The API dispatches Agent records whose
intervals are due. Projects that use paid RBAC work configure an Agent with slug
`rbac-module-executions-check` and interval `* * * * *` through the Agent
admin, SDK or project seed. This also schedules retries and funnel reminders
when no new message arrives. Set an empty interval to pause the job.

On installations that previously used a separate crontab entry for
`/api/rbac/executions/cron`, configure that Agent before redeploying if the
worker is still required. Deployment removes the separate entry and its
credentials file. A database migration alone preserves the existing Agent
records.

The job calls the public API hostname and verifies its certificate. With
`USE_CLOUDFLARE_SSL=true` the hostname resolves to Cloudflare, which presents
its edge certificate; otherwise Traefik serves the Let's Encrypt certificate.
Both chains are publicly trusted. If the server resolves the API hostname to
itself while Traefik holds a Cloudflare Origin CA certificate, curl cannot
verify the chain: add `--cacert` with the Cloudflare Origin CA root to the job
in `api/set_cron_jobs.yaml` rather than disabling verification.

Successful ticks return HTTP 204 with an empty body. curl appends errors to
`/home/code/api_agent_agents_cron.log`.

### Host revalidation secret

Host invalidates tags and page paths through `POST /api/revalidate`. The
API and Host share `HOST_SERVICE_REVALIDATION_SECRET`. The API sends it in
`X-HOST-REVALIDATION-SECRET`. When Host rejects a request, Consistency leaves
the batch pending and retries it.

The API and Host require this secret at startup. The deployer checks the
shared setting before provisioning and the containers check it before API
migrations or Host warmup. An empty value, whitespace or the example
placeholder stops startup. The Host image build needs no secret.

Configure both services before releasing the upgrade. Separate processes
can validate their local settings only. After rotating the secret, verify
that a page edit invalidates the cached document on each Host replica.

1. Generate a value with `openssl rand -hex 32` for each environment.
2. Set it as `HOST_SERVICE_REVALIDATION_SECRET` in `tools/deployer/.env` and
   the production GitHub secret. Use `PREVIEW_HOST_SERVICE_REVALIDATION_SECRET`
   for the preview GitHub secret.
3. Render the API and Host environment files again through the deployment
   workflow or `./api.sh up` and `./host.sh up` from `tools/deployer`.
   An image release alone does not add the variable to existing services.

On a new local installation, `./create_env.sh` generates the secret in
`apps/api/.env` and copies it to `apps/host/.env.development.local`.
On an existing checkout, keep the API value and run `./create_env.sh`
to fill a missing Host entry. If the files disagree, align them manually.
Restart both services after changing the value.

### Traefik log level

Traefik defaults to `INFO`. For a short troubleshooting window, set
`TRAEFIK_LOG_LEVEL=DEBUG` in `tools/deployer/.env` or the matching production
or preview GitHub secret, then redeploy only Traefik:

```bash
cd tools/deployer
./traefik.sh up
```

Collect the required diagnostic sample, set the value back to `INFO` (or remove
the override), and run the same deployment command again. Confirm the restored
level from the service command and recent logs:

```bash
docker service inspect traefik_traefik \
  --format '{{json .Spec.TaskTemplate.ContainerSpec.Command}}'
docker service logs traefik_traefik --since 10m
```

Never leave `DEBUG` enabled after troubleshooting; it can repeatedly expose
dynamic routing details and credential hashes in logs.

### Finding an API error

The standard Swarm deployment sends API output to the Linux system journal on
the node that ran the task. The tag is `sps-api-<API_SERVICE_NAME>`; the default
is `sps-api-api`. The deployer checks that a new entry reaches
`/var/log/journal` **before** replacing the API service. Task replacement
preserves the node's journal. On a multi-manager Swarm, check the node of each
relevant task with `docker service ps api_api`. A different node has its own
history. Logs written by an older deployment using Docker's json-file driver
stay with that old container. To see which driver the running deployment
uses, run `docker service inspect api_api --format '{{json .Spec.TaskTemplate.LogDriver}}'`.
For a service still using Docker's default or json-file driver, start with
`docker service logs api_api --since 1h`. See the [Docker journald driver](https://docs.docker.com/engine/logging/drivers/journald/) and [systemd retention settings](https://www.freedesktop.org/software/systemd/man/latest/journald.conf.html).

Connect to the node by SSH with an authorized operator account. These examples
use `jq` to select only incident records from API output. Use the ID shown in
the failed HTTP response, or in a Telegram alert:

```bash
tag=sps-api-api
request_id='paste-the-request-id'
sudo journalctl -t "$tag" --since '7 days ago' --no-pager -o cat |
  jq -Rc --arg id "$request_id" 'fromjson? | objects | select(.event == "api.error" and .requestId == $id)'
```

Start with `category`, `reason` (when recognized), `status`, `route`,
`operation.stage` and `locations[].frames`. The first application location
identifies a source line in the deployed revision; use the task's image to
match it to the release. `ids` contains UUID route parameters, which identify
resources. `subjectId` identifies the subject only when its signed JWT verified.
Operator calls, anonymous requests and unverifiable credentials are marked
separately. An error in a database driver can carry an allowlisted driver code.
For chat attachments the stage distinguishes parsing, validation, storage and
message persistence. Reproduce the operation with a test Subject, equivalent
permissions, synthetic input and the same file types and sizes.

To follow a failing call, copy its `traceId`. Read each linked
`downstreamRequestId` separately if a nested call started another trace. A
repository or background error in the same request can appear as `runtime.error`:

```bash
trace_id='paste-the-trace-id'
sudo journalctl -t "$tag" --since '7 days ago' --no-pager -o cat |
  jq -Rc --arg id "$trace_id" 'fromjson? | objects | select((.event == "api.error" or .event == "runtime.error") and .traceId == $id) | {occurredAt,event,requestId,parentRequestId,downstreamRequestId,route,status,operation,locations}'
```

To watch new incidents, or review which routes returned the most server errors:

```bash
sudo journalctl -t "$tag" -f -o cat |
  jq --unbuffered -Rc 'fromjson? | objects | select(.event == "api.error" or .event == "api.telegram.unavailable")'
sudo journalctl -t "$tag" --since yesterday --no-pager -o cat |
  jq -Rr 'fromjson? | objects | select(.event == "api.error" and .status >= 500) | .route' |
  sort | uniq -c | sort -nr
```

The versioned records feed **Settings → Logs** in Admin V2. Administrators
can filter incidents by request and Subject ID and read counts and route
summaries for this installation. [Private route grants](../../apps/api/README.md#admin-v2-diagnostics)
also allow API access independently of panel access. The private index
accepts events marked by either logger.
It keeps their individual event IDs and occurrence times, and stores only
the diagnostic projection. It excludes general stdout/stderr and the
unversioned history from previous releases.

Deploy the updated installation using the API playbook. It creates a separate
Swarm service, `api_diagnostics`, in global mode on the API's manager nodes
and provisions its database account after the API migrates the technical schema.
The API image supplies `journalctl`. Only the collector mounts
`/var/log/journal` and the node's machine ID, read-only. It runs as a
non-root user with the host's numeric `systemd-journal` group, no added Linux
capabilities, and a memory limit. The group ID must match on the manager nodes,
and the deployment inventory must include the node running PostgreSQL.
There is no Docker socket mount.

If you tested the earlier PR with prefixed settings, rename the diagnostics
variables by dropping the `SPS_` prefix. Keep the same source value in the API
and collector so the retained events stay visible. Restart both together.
The Docker journal label and the collector now use `DIAGNOSTICS_SOURCE`.

`DIAGNOSTICS_SOURCE` defaults to an installation identifier derived from
the API hostname. To keep the source stable when changing that hostname, set
the existing identifier in the deployer's environment or Actions repository
variable (`PREVIEW_DIAGNOSTICS_SOURCE` for preview). Each installation and
environment must have its own value. Both `github.sh up PREVIEW` and
`api.sh up PREVIEW` read only
`PREVIEW_DIAGNOSTICS_SOURCE`. A blank value leaves an existing Actions
variable unchanged. The deployment passes that value to the
API, the Docker logging metadata and the collector. Source, service metadata
and host identity are checked before parsing a record. The collector uses a
dedicated Swarm secret and a PostgreSQL login limited to inserting events and
reading/writing its own delivery checkpoint through row-level policies. The
root-only copy of that secret is under `/root/.sps-diagnostics/` on the
deployment manager. Keep that file protected and available for redeploys. The
diagnostics database is connected on the internal network.

The collector polls in batches of at most 100 journal entries per node.
Storage and the stream cursor commit together. During a database outage the
collector retries with a bounded delay, independently of API request handling.
After a restart it resumes at the committed cursor. A missing cursor caused
by journal rotation records a coverage gap and resumes from available history.
Records more than 14 days old are excluded even on replay. The
`diagnostics-purge-expired` Agent task physically removes expired rows in
bounded batches. Verify delivery timestamps and coverage in the Admin V2
summary and use the collector service's own fixed operational messages to
diagnose a failure. A webhook that updates only the API task does not update
its collector image. For a change to the diagnostics protocol or collector,
run `./api.sh up` to update both services and provision their grant.

The node administrator controls journal rotation, rate limiting and free space.
`sudo journalctl --disk-usage` shows current usage;
`sudo journalctl -t "$tag" --no-pager -o short-iso | head -1` shows the oldest
available API entry. A seven-day query does not guarantee seven days of
retention. Disk loss, rotation and journal rate limits can remove entries.
The private Error log retains delivered events for up to 14 days. Node
loss, journal rate limiting and a delivery outage longer than source retention
can reduce its coverage.

Telegram is optional. Set the four `BUG_SERVICE_*` entries in the deployer's
`.env.example` in your local `.env`, or supply the corresponding repository
secrets for Actions (with `PREVIEW_` on preview deployments). Keep the bot
token private. A blocked network results in one delivery attempt, a local
`api.telegram.unavailable` event and a cooldown. There is no backlog to replay.
See [API diagnostics](../../apps/api/README.md#environment) for the precise
per-process limits and the one allowed chat-migration retry.

Only trusted server operators should have journal or Docker access. The
administrator's read-only Error log uses the private index and bounded queries.
The request ID is a lookup key. Downstream installations with a different
logging driver must deliver the same versioned records through a separate
collector with a persistent source cursor and the same projection and
installation-scoped grant. Exclude both the private index and any temporary
capture data from long-lived backups, and keep source retention under operator
control. When rolling back, stop the collector, retain scheduled expiry until
the remaining incidents have expired, and preserve the technical schema.

#### Local file delivery without journald

Set a unique `DIAGNOSTICS_SOURCE` in the API's development environment
and in the separate collector process. Create a private temporary directory
with `mktemp -d`. Set `DIAGNOSTICS_INPUT` to a file in that directory
and keep the path stable while testing. From the repository root, start the API
with its development command and direct its output to the safe capture writer:

```bash
(cd apps/api && bun run dev) 2>&1 | bun --no-env-file --tsconfig-override=tsconfig.base.json tools/runtime/diagnostics-collector/index.ts capture "$DIAGNOSTICS_INPUT"
```

Capture only writes versioned records matching the source, rotates between complete
lines at 16 MiB, and retains the current file and one predecessor.

After applying the normal development migrations, provision the source's
delivery login using `tools/deployer/api/create_diagnostics_role.sh` with
the local PostgreSQL container ID, the role name `sps_diag_` followed by
the first 48 hex characters of SHA-256 of `DIAGNOSTICS_SOURCE`, and the
source itself as arguments. Pass a private file containing a 64-character
random hexadecimal password over stdin. Configure the collector's
`DIAGNOSTICS_DATABASE_HOST`, `DIAGNOSTICS_DATABASE_PORT`,
`DIAGNOSTICS_DATABASE_NAME`, `DIAGNOSTICS_DATABASE_USERNAME`
and `DIAGNOSTICS_DATABASE_PASSWORD_FILE` with that login and the
connected development database. The default port is 5432. Set
`DIAGNOSTICS_DATABASE_TLS=true` when the database requires verified TLS.
Start the reader in another terminal:

```bash
bun --no-env-file --tsconfig-override=tsconfig.base.json tools/runtime/diagnostics-collector/index.ts file "$DIAGNOSTICS_INPUT" developer-stream
```

Use a new stream name for each separate capture input. Stop the capture writer
and collector when testing is complete, then remove the private temporary
input according to your local retention needs.

### Traefik access log and security headers

Traefik writes one JSON line per request to stdout, beside its own log, and
drops every request header value from that line because requests carry
credentials in headers. Read both with:

```bash
docker service logs traefik_traefik --since 10m
```

Header filtering leaves query parameters visible in request URLs. Keep
credentials out of query strings and redact sensitive URLs before sharing
logs. Verify changes with a synthetic marker in each location and inspect
the resulting JSON line.

The Traefik container log rotates at 10 MB and keeps three files. The API uses
the persistent system journal described above.

The api, host, mcp and telegram routers attach a headers middleware that sends:

- `Strict-Transport-Security: max-age=31536000`, without `includeSubDomains` or
  `preload`, because the host may run on the apex domain and hostnames outside
  this deployer would be pinned to HTTPS as well;
- `X-Content-Type-Options: nosniff`;
- `Referrer-Policy: strict-origin-when-cross-origin`.

No `Content-Security-Policy` and no frame policy are sent: pages embed widgets
in frames, and a content policy has to be written for each application.

Each service defines its middleware in its own labels, beside its router.
Traefik restarts when the deployer applies changed certificates. A middleware
defined on Traefik's own labels can be missing after a restart
([traefik/traefik#9363](https://github.com/traefik/traefik/issues/9363)).
Every router that references a missing middleware then stops serving requests.

`./traefik.sh up` applies the access log, and each service's own script applies
its headers. `./up.sh` runs both.

### Hardened rollout and verification

Before rollout, confirm DNS and certificates for the Portainer HTTPS hostname
and confirm that no authorized integration depends on public ports `5432` or
`9000`. Run the normal coordinated deployment so Traefik and Portainer are
updated before PostgreSQL, Redis, API, and MCP:

```bash
cd tools/deployer
./up.sh
```

The PostgreSQL and Redis playbooks intentionally stay small: render the Compose
file and deploy the stack, and for PostgreSQL copy the role script the stack
mounts. The Redis wrapper rejects an empty password, and the container command
refuses to start unless it can launch Redis with `requirepass`. Redis stores its
RDB snapshot in `/data`, which is backed by `/home/code/redis_data` on the
server. Both singleton Swarm services use the default stop-first update order,
so two PostgreSQL or two Redis processes never write to the same data directory
at the same time.

After deployment:

```bash
docker service ls
docker service ps traefik_traefik
docker service ps portainer_portainer
docker service ps postgres_postgres
docker service ps redis_redis
ss -ltnp
```

Verify all expected replicas are healthy, ports `5432` and `9000` are absent
from host listeners, Portainer is available over HTTPS, API can use PostgreSQL
and Redis, and MCP logs contain no password-to-passwordless-Redis warning.
Confirm the provider firewall still exposes only `22`, `80`, and `443`.

Prefer fixing forward if the rollout fails. Reverting to a version before this
hardening restores the public `5432`/`9000` configuration and catch-all TCP
routers. If rollback is unavoidable, restrict those ports at the provider
firewall first and recheck host listeners immediately afterward.

## Browser origins for the API

The API and Telegram services echo any HTTP(S) browser `Origin` in
`Access-Control-Allow-Origin`, with credentials allowed, until
`API_CORS_ALLOWED_ORIGINS` is set. A production deployment lists the origins of
its own front ends in `tools/deployer/.env`, comma-separated and without
spaces:

```dotenv
API_CORS_ALLOWED_ORIGINS=https://domain.com,https://admin.domain.com
```

`api.sh` and `telegram.sh` write the value into both service environments, and
`github_deployer.sh` creates the matching GitHub Actions variable; preview
deployments use `PREVIEW_API_CORS_ALLOWED_ORIGINS`. List the host and every
other front end that calls the API from a browser: an origin that is missing
from the list cannot read API responses in the browser. An empty value keeps
the echo. A change takes effect when `api.sh` and `telegram.sh` run again.

Opaque `Origin: null` values (including sandboxed HTML previews) and malformed
origins never receive credentialed CORS access. A nonempty list of invalid entries
or separators denies all origins instead of enabling the permissive default.
CORS controls browser response access; it does not replace RBAC or prevent
non-browser requests and simple cross-origin writes. Configure the production
list explicitly.

## Knowledge embedding provider

Knowledge uses the OpenAI API by default. Set `OPEN_AI_API_KEY` for
`text-embedding-3-large` with 768 dimensions and for file analysis. To use the
private `apps/llm` service and its Ollama embedding model, configure
`tools/deployer/.env` with:

```dotenv
KNOWLEDGE_EMBEDDING_PROVIDER=llm
OLLAMA_EMBED_MODEL=nomic-embed-text
OLLAMA_EMBED_DIMENSIONS=768
```

To send indexing chunks and search queries directly from `apps/api` to
OpenRouter instead, configure:

```dotenv
KNOWLEDGE_EMBEDDING_PROVIDER=openrouter
KNOWLEDGE_OPEN_ROUTER_EMBEDDING_MODEL=qwen/qwen3-embedding-8b
OPEN_ROUTER_API_KEY=sk-or-v1-...
```

`api.sh` writes the selected provider, OpenRouter model, and API keys into the
server API environment. `llm.sh` writes the local Ollama model and dimensions
into the server LLM environment. `github_deployer.sh` stores the provider/model settings in GitHub Actions
Variables and keeps the API key in Secrets. Preview deployments use their
`PREVIEW_`-prefixed names.

Indexing rebuilds incompatible vectors after switching to or from OpenAI.
Authorized searches refresh their own Source scope. Run the Knowledge index
command to rebuild the shared catalog before general searches.

The server playbook adds `ANSIBLE_USER` to the `docker` group. An SSH session
that was already open before provisioning must be closed and opened again
before commands such as `docker ps` work without `sudo`.

## File storage

The API stores uploads with the provider named by `FILE_STORAGE_PROVIDER`.
`api.sh` does not forward that variable, so a server deployment runs the `local`
provider: uploads are written to `/home/code/api_data` on the server, mounted at
`apps/api/public/file-storage/dynamic` in the API container, and served from the
API origin under `/public`. Every file response carries
`X-Content-Type-Options: nosniff` and `Content-Security-Policy: sandbox`, so a
file opened in a tab cannot run script as the API origin
(`libs/modules/file-storage/README.md`).

Production deployments should store uploads with the `aws-s3` or `vercel-blob`
provider, which serves files from an origin outside the application. Switching
a server deployment requires forwarding more variables through `api.sh` and
`api/api.env.j2`:

- `vercel-blob`: `FILE_STORAGE_PROVIDER`; `BLOB_READ_WRITE_TOKEN` is already
  forwarded.
- `aws-s3`: `FILE_STORAGE_PROVIDER`, `AWS_S3_BUCKET_NAME` (the template renders
  `AWS_S3_BUCKET`, which the provider does not read), and `AWS_ACCESS_KEY_ID`
  and `AWS_SECRET_ACCESS_KEY`, which the template renders but `api.sh` does not
  pass; `AWS_REGION` is already forwarded.

Until then the `FILE_STORAGE_PROVIDER=vercel-blob` line in `.env.example` has
no effect on the API. Check its token before forwarding the variable, because
a placeholder token would break uploads on the next deploy.

`FILE_STORAGE_MAX_UPLOAD_BYTES` bounds a single upload and defaults to 50 MiB:

```dotenv
FILE_STORAGE_MAX_UPLOAD_BYTES=52428800
```

`github_deployer.sh` syncs the value to `FILE_STORAGE_MAX_UPLOAD_BYTES` for
production and `PREVIEW_FILE_STORAGE_MAX_UPLOAD_BYTES` for preview. The
Ansible workflow reads the corresponding Variable and `api.sh` writes the
limit into the server API environment. Set `API_MAX_REQUEST_BODY_BYTES`
(128 MiB by default) above the largest upload, allowing for multipart overhead.

### Optional AWS S3 provisioning

`aws.sh` configures IAM users and permissions for SES whenever
`ROOT_AWS_ACCESS_KEY_ID` is supplied. S3 provisioning is independent of SES.
In `tools/deployer/.env`, leave both names empty to skip S3:

```dotenv
AWS_S3_BUCKET_NAME=
AWS_S3_DEV_BUCKET_NAME=
```

Set `AWS_S3_BUCKET_NAME` to create a production bucket. Set
`AWS_S3_DEV_BUCKET_NAME` only when a separate development bucket is needed.
Each name must be globally unique. The deployer does not derive bucket names
from `PROJECT_NAME` or append `dev`. To keep managing an existing development
bucket, put its exact name in `AWS_S3_DEV_BUCKET_NAME`.

Run `./aws.sh up` from `tools/deployer` as part of the normal deployment, or
use `./up.sh`, which includes that step. Adding a bucket to an existing SES
installation updates its IAM policy without issuing new access keys.
This provisions storage and permissions; the API's storage provider still
requires the configuration described above. SES sender verification and
account sending quotas remain AWS account settings.

`./github.sh up` synchronizes both names as Actions Variables, with `PREVIEW_`
prefixes when invoked with `PREVIEW`. Empty names remove those provisioning
Variables and their old same-name Secrets, so a later Actions deployment
cannot reuse an obsolete bucket name. Synchronize after clearing a name.
Other empty settings retain the synchronization behavior documented below.

Clearing a name does not delete an existing bucket, revoke its IAM policy, or
erase its previously generated GitHub storage settings. Clean up unused
resources explicitly after checking their contents. `./aws.sh down` deletes
only named, empty buckets before removing IAM users and GitHub credentials;
a non-empty bucket or an AWS error stops the command. It never force-deletes
stored files.

Local regression checks run the shell orchestration and Ansible conditions,
templates, and file operations with cloud and GitHub calls replaced by fixtures:

```bash
node --test tools/deployer/aws/configuration.test.mjs
```

## Let's Encrypt certificates

The non-Cloudflare deployment serves HTTP-01 challenge files through the
Certbot nginx container and Traefik's Docker Swarm provider. The deployer:

- creates the shared `traefik_overlay` network explicitly;
- keeps the host's system nginx disabled so Traefik owns ports 80 and 443;
- verifies that the challenge file is publicly reachable before invoking
  Certbot.

DNS must resolve each service hostname to `ANSIBLE_HOST`, and inbound TCP port
`80` must remain open until certificate issuance finishes. If certificate
creation stops at `Verify ACME webroot is publicly reachable`, check DNS and
the Lightsail firewall first; Certbot has not contacted Let's Encrypt yet. If
DNS was just changed, wait for the public record to resolve to `ANSIBLE_HOST`
and rerun the affected service deployment. Certificate failures stop the
deployment instead of registering an unusable certificate path in Traefik.

### How Traefik gets renewed certificates

The root job runs at 04:00 server time and writes to
`/var/log/letsencrypt/renew.log`. After each `certbot renew` it checks the
certificates already on disk, including on days when nothing was issued.
If renewal fails, the job still tries delivery and returns a failure.

On the Swarm manager, delivery reads enabled services with a TLS router and a
single literal `Host` rule. It skips HTTP-only routers and services scaled to
zero, and checks each hostname once. During provisioning, `domain.sh` also
supplies the hostname of the service about to start. For example, an empty
`MCP_SERVICE_SUBDOMAIN` resolves to `mcp.<DOMAIN>` in `mcp.sh`. Renewal reads
that name directly from the deployed router.

Each active name must have one matching pair of paths in
`/home/code/traefik.yml` and a Certbot lineage under
`/etc/letsencrypt/live/<hostname>/`. Delivery checks all registrations,
private keys, names, expiry dates and trust chains before replacing files in
`/home/code/certs`. An error in one route stops the batch. Repair that route
and retry. Unused registrations do not require a Certbot lineage.

Changed files or a new registration trigger one forced update of
`traefik_traefik`. Its single replica stops before the replacement starts,
briefly interrupting HTTPS. A failed update is retried on the next run.
Even when all files match, the job connects to each public hostname on port
443 with SNI, validates TLS and compares the leaf SHA-256 fingerprint with
the Certbot source. The manager must be able to reach those addresses.

### Upgrade one existing Let's Encrypt installation

1. Review the project's `tools/deployer/.env`, Ansible inventory, DNS and
   active Swarm routes. Confirm the intended manager and `CERTBOT_SERVICE_NAME`.
   Check custom routing rules, shared managers, wildcard certificates and
   nonstandard lineage names separately before applying this procedure.
   With `USE_CLOUDFLARE_SSL=true`, use the Cloudflare Origin CA workflow.
   The public edge certificate differs from the origin. Check for an old
   renewal job separately when switching providers.
2. Schedule a maintenance window. Securely back up the root cron entry,
   `/home/code/certbot_renew_ssl_and_update_traefik.sh`, any installed
   `/usr/local/lib/traefik-certificates` tools, `/home/code/traefik.yml` and working
   certificate pairs with their permissions. Keep private keys off Git.
3. After updating the project, run `./certbot.sh up` from `tools/deployer` on
   the Ansible controller. This applies the Certbot installation, HTTP-01
   service and `certbot/generate_certbot_renew_script.yaml`. Updating an
   application image alone leaves the old job in place. If a service lacks
   its certificate or registration, review the cause and run that service's
   provisioning script, for example `./mcp.sh up`.
4. On the manager, run
   `sudo python3 /usr/local/lib/traefik-certificates/sync_certificates.py` to deliver
   existing certificates without requesting new ones. Confirm exit status
   zero and a verified fingerprint for every active name. Repeat once.
   Unchanged files should leave the running Traefik task in place.
5. From outside the installation, check each hostname. In Bash, substitute
   the actual address and compare the fingerprint with step 4.

   ```bash
   set -o pipefail
   name=mcp.example.com
   openssl s_client -connect "$name:443" -servername "$name" \
     -verify_hostname "$name" -verify_return_error </dev/null |
     openssl x509 -noout -dates -fingerprint -sha256
   ```

   For MCP, open `/` and confirm the OAuth connection page shows the full
   `/mcp` URL. Check discovery and an anonymous `POST /mcp` (401 with an OAuth
   challenge). Sign in with PKCE and check `initialize` and `tools/list`.

If verification fails, compare DNS, the registered paths and the source and
served fingerprints. Check the Swarm update state and the renewal log. To
roll back, pause the job, restore the saved configuration, tools and still
valid pairs, force one Traefik update, and repeat the external checks before
restoring the schedule. Recheck the next scheduled run.

### Local certificate tests

From the repository root, use Python 3.10+ with PyYAML, Jinja2, cryptography
and the OpenSSL CLI. To include a loopback Traefik instance, first make
`traefik:v3.7` available locally and set `TEST_TRAEFIK=1`.

```bash
python3 -B -m unittest discover -s tools/deployer/traefik -p 'test_*.py' -v
```

## GitHub Actions deployment

GitHub-hosted runners cannot use a local key path. Encode the private key as one
line and store it as a repository secret:

```bash
base64 < ~/Downloads/LightsailDefaultKey.pem | tr -d '\n'
```

Configure the production connection in GitHub Actions:

- Variables: `ANSIBLE_HOST`, `ANSIBLE_PORT` (`22` for a default Lightsail
  instance), and `ANSIBLE_USER` (`ubuntu` for a Lightsail Ubuntu image).
- Secrets: `ANSIBLE_PRIVATE_KEY_BASE64`.

Leave `ANSIBLE_PASSWORD` empty when using a private key. Preview deployments
use the corresponding `PREVIEW_ANSIBLE_*` names in the same respective stores. The workflow decodes the key into an ignored file
with mode `0600` before Ansible connects. When `github_deployer.sh` is used, it
encodes `ANSIBLE_PRIVATE_KEY_FILE` automatically if
`ANSIBLE_PRIVATE_KEY_BASE64` is empty.

GitHub-hosted runners start every run with an empty `known_hosts`, so each
workflow run accepts the host key the server presents first. Host key checking
therefore protects deployments run from an operator's machine; to protect
workflow runs as well, write the server's verified key to the runner's
`~/.ssh/known_hosts` before the deployer connects.

A deployment runs when a pull request from `main` into one of the branches that
`github_deployer.sh` creates is merged: `ansible-up` or `ansible-down`, and
`ansible-up-preview` or `ansible-down-preview` for the preview environment. The
`Env` workflow (`.github/workflows/deployer.yml`) starts only for pull requests
into `ansible-*` branches and calls `.github/workflows/ansible.yml` only after a
merge. That workflow runs the script named by the second segment of the branch
name, `up.sh` or `down.sh`, and uses the `PREVIEW_` Secrets and Variables when the name
contains `-preview`. Closing the pull request without merging deploys nothing.
To start a deployment by hand, choose **Run workflow** on the `Ansible` workflow
and select one of these branches; the run uses that branch's copy of the
workflow files. A run started from `main` finds no script and fails.

Before retiring a reusable workflow, search for callers under
`.github/workflows/` and inspect their runs. For example, a deployment
triggered by `Env` appears in the caller's run history even when the
called workflow has no recent manual runs.

Never commit a Lightsail private key, the generated `inventory.yaml`, or a real
`.env` file. They are ignored by the repository.

### First administrator in GitHub Actions

Before configuring an administrator, protect the GitHub environments `production`
and `preview`. Restrict each to its trusted deployment branch (`ansible-up`
and `ansible-up-preview`, respectively). Enable branch protection or an
applicable ruleset on those branches. A run with installation credentials
refuses an unprotected branch. Use environment reviewers to restrict who
can launch trusted installation code and images. Verify the SSH host key
before transmitting credentials.

1. Choose an address you control and save a unique password in a password
   manager. Use single-line values and a password of at least 8 characters
   and at most 72 UTF-8 bytes. Use different credentials for each environment.
2. In that environment's **Secrets**, set `RBAC_SUBJECT_IDENTITY_EMAIL` and
   `RBAC_SUBJECT_IDENTITY_PASSWORD`. Use these exact names in both environments
   without a preview prefix. Remove any secrets with these names at repository
   or organization scope to prevent fallback. Keep them out of deployer
   files, application env templates and sync lists.
3. Run the matching installation workflow before allowing user traffic. An
   incomplete pair fails the run. With both entries absent, deployments skip
   administrator creation. The normal release webhook never receives the pair.
4. Sign in with the initial password for a new account or the current password
   for an existing account. Change the initial password in account settings.
   To stop managing this email, remove both GitHub secrets. The initial
   password cannot be retrieved from the
   [GitHub secrets API](https://docs.github.com/en/rest/actions/secrets#get-an-environment-secret).
   Keep access to the mailbox for recovery.

The installer mounts [two temporary Swarm secrets](https://docs.docker.com/engine/swarm/secrets/)
in a single task. The task runs migrations, seed and the database command
without serving HTTP. The deployer removes the task and secrets before starting
the API from the same image digest. The API runs its normal migrations and
seed again. Only the installation task needs the credential files. Treat the
runner, Ansible controller, Swarm manager and installation image as trusted.

If installation fails, check the task status and cleanup before retrying.
After an interrupted run, wait for the previous task to finish and rerun the
same workflow. It removes stale resources for that environment. Keep the
initial password until sign-in succeeds.

Each full installation with the pair configured restores administrator access
for the selected email. This can promote an existing verified password account.
A surviving Identity retains its current password. If its Subject link was
deleted, the installer creates a new Subject. If the Identity itself was
deleted, the configured password becomes active again for the newly created
account. Previous Subjects keep their grants. Review them separately.

Remove both environment secrets **before** permanently revoking the role,
deleting the account or changing the owner's email. Review old grants and
active sessions when changing the configured address. A later installation
without the pair skips administrator setup.

### Secrets, Variables, and synchronization

GitHub Actions allows 100 repository Secrets and 500 repository Variables.
A `PREVIEW_` prefix uses another slot in the same repository; it does not create
an Environment or a separate quota. See the [Secrets reference](https://docs.github.com/en/actions/reference/security/secrets)
and [Variables reference](https://docs.github.com/en/actions/reference/workflows-and-actions/variables).
Variables are plain configuration and are not automatically masked in logs.

`github_deployer.sh` and `github_releaser.sh` contain separate, explicit
`SECRETS` and `VARIABLES` lists. Passwords, private keys, authentication tokens,
provider credentials, private invite links, and potentially authenticated
service URLs stay in Secrets. Portainer webhook URLs also stay in Secrets:
the URL contains the token that can update a service. Service names, domains,
ports, public service URLs, model names, limits, and public identifiers use
Variables. Classification is explicit; a word such as `TOKEN` in a lifetime
setting does not make that setting a credential.

Synchronization reads values from the selected local `tools/deployer/.env`.
It does not manufacture application defaults. An unset or empty setting is
skipped, leaving an existing remote value intact, except for the optional
S3 bucket names, MCP discovery and identity settings, and production
webmaster verification variables. An explicitly configured
value is copied, including `0`, `false`, and a value equal to today's default.
Service scripts, templates, and runtime configuration still supply defaults
when the corresponding setting is absent. Delete a remote override explicitly
when you want that setting to follow future defaults again.

For normal synchronization, run from `tools/deployer`:

```bash
./github.sh up
# With the preview deployment's values in .env:
./github.sh up PREVIEW
```

Both commands target the repository in `GITHUB_REPOSITORY`. They do not deploy
services. `github.sh down` removes the listed configuration; it is not a reset
or a prerequisite for an upgrade.

Variables are written before Secrets to free slots occupied by non-sensitive
settings. Each successful variable write removes the obsolete same-name
Actions Secret. A failed write leaves that Secret intact and stops the script.
Retries update the same variable and tolerate an already removed Secret.
Values and GitHub tokens travel through JSON on stdin, not command arguments;
console output contains names and status only. Service `fill_github.yaml` and
`clear_github.yaml` playbooks use the same stores. Codespaces entries retain
those playbooks' existing Secrets behavior.

#### Updating an installation that stores everything in Secrets

1. Pause automatic releases/deployments for the migration. Keep a complete
   private copy of the deployment `.env`, including custom overrides.
2. Update the workflows on `main` and any deployment branches that will run
   them. The new workflows read non-sensitive settings from `vars.*`; there
   is no fallback to `secrets.*`. Complete the following synchronization
   before running a workflow from the new version.
3. Give the deployment GitHub token repository **Variables: write** and
   **Secrets: write** permissions (plus its existing branch permissions).
4. Run `./github.sh up` with production values, and `./github.sh up PREVIEW`
   with preview values if that deployment exists. This moves configured
   values and removes their obsolete Secret entries. Unconfigured names
   remain untouched, except for empty S3 provisioning names; do not delete
   an override whose value is missing locally.
5. Move existing generated public service addresses to same-name Variables
   before building images: `NEXT_PUBLIC_API_SERVICE_URL`,
   `NEXT_PUBLIC_API_SERVICE_WS_URL`, `NEXT_PUBLIC_HOST_SERVICE_URL`,
   `NEXT_PUBLIC_TELEGRAM_SERVICE_URL`, and `MCP_SERVICE_PUBLIC_URL`, including
   the corresponding preview names when used. Service deployment playbooks
   generate these Variables on a fresh installation and subsequent service
   deployments. Keep `PORTAINER_*_UPDATE_URL` in Secrets.
6. Check that production and preview values are separate. Run a Docker build
   with `VERIFY_ONLY=true`, then resume the normal deployment flow. An old
   workflow reading a migrated setting from Secrets will receive an empty
   value, so do not run old deployment branches after migration.

The sync scripts also forward the configurable API/RBAC limits, security
summary settings, and Telegram webhook secret. Ansible writes
`HOST_SERVICE_DOCKER_HUB_REPOSITORY_NAME`, `STRIPE_SECRET_KEY`, and `REDIS_PORT`
under the same names consumed by service scripts.

Local regression checks make no GitHub writes and do not deploy a server:

```bash
node --test tools/deployer/github/configuration.test.mjs tools/deployer/github/github-node-api/variables.test.js
```

They exercise production/preview sync and teardown, Secret/Variable selection,
empty settings, failed variable migration, private `.env` generation, and
Docker build environment selection using synthetic values and mocked GitHub
requests.

## Upgrade an existing deployment

Complete steps 1–4 before publishing a release or manually upgrading an
existing installation. Use step 5 to verify the rollout.

1. Record the running image tags and digests, the target commit, and the
   installed stack configuration. Compare that Git range for migrations, seed
   data, deployer templates, and API routes. Review the release notes and the
   commit instructions described in the [downstream migration contract](../../.agents/contracts/engineering/downstream-migrations.md).
   If a previous rollout failed, check the installed Drizzle journals against the
   source history. The running image alone cannot establish what SQL ran. See
   [divergent migrations](../../.agents/workflows/engineering/adapt-upstream.md#divergent-drizzle-migrations).
   If a restore leads to PostgreSQL `42P07` (relation already exists), check
   the effective `DATABASE_NAME`. Compare the table in `public` with the
   entity's migration journal in `drizzle`. A restore that omitted the journal
   can cause the migrator to replay a table creation. Reconcile the restore
   with the backup before retrying.
2. Resolve migration commands before the image build. Follow `migrate.sh seed`
   and `api:db:generate` into the nested Nx aggregates. Check the shell commands
   inside each aggregate because Nx resolves those targets when the commands run.
   Use `npx nx show projects --json` and `npx nx show project <project> --json`
   to check that each `nx run` names a defined target. Check `npm run` references
   against `package.json`. Fix any missing targets before trying the full startup.
3. Check the effective service environment, mounts, and schedules on the Swarm
   manager. Apply changes to the stack before the image rollout. Confirm the
   [application database role](#postgresql-roles),
   [private-file mount](#container-user), [Host revalidation secret](#host-revalidation-secret),
   [worker schedule](#agent-and-rbac-worker-schedules), and
   [API readiness probe](#docker-image-rollout). A service webhook updates the
   image. Stack configuration comes from the deployer.
4. Take a verified [PostgreSQL backup](#nightly-database-dumps) and copy the
   persisted files, including any external storage. Restore them into isolated
   staging with its own credentials and endpoints. Start the candidate API image
   with its normal entry point [`./start.sh api`](../../start.sh). Require the
   full `bash ./migrate.sh seed` sequence to succeed and the API readiness probe
   to pass. Check representative data after startup. To isolate a migration or
   seed failure, run `bash ./migrate.sh seed` from the repository root with the
   staging API environment and the image's runtime versions. Pause production
   writers for changes that cannot safely run alongside the old application.
5. After rollout, use `docker service ps --no-trunc <service>` to verify the
   expected digests and replicas. Confirm that the API container is healthy and
   `GET /api/rbac/subjects/authentication/me` with `Cache-Control: no-store`
   succeeds. Check the flows affected by the version change. For paid agent work,
   verify that the authenticated cron request returns 204 and the configured
   Agent runs.

If migrations have changed the database and an image rollback cannot use the
new schema, [restore the pre-upgrade backup](#nightly-database-dumps) into a
separate PostgreSQL instance. Validate the restored schema and data. Switch to
the matching image, stack configuration, and files together. Reconcile writes
accepted after the backup before switching traffic.

### Upgrading password registration

Before rollout, check that staging can deliver the registration code and that
its RBAC permissions allow both registration requests for the intended callers.
Apply the Identity migration and seed the updated permissions. Release the API,
Host, SDKs and any project-specific registration forms together. Pause new
registrations and sign-in method linking until the old API instances are out
of service. Rehearse sign-in with existing passwords and linked Google accounts.

Before enabling code requests, check that the API can reach Host at
`NEXT_PUBLIC_HOST_SERVICE_URL` and both servers use the same private
`RBAC_SECRET_KEY`. Host must serve the updated email generator. Try a code in
each supported language. Check [project templates](../../libs/modules/notification/models/template/README.md#email-verification-codes)
and Startup overrides for registration, adding a password and changing email.
The built-in layout requires no template records.

Follow the password recovery link from sign-in and check that the email form
appears. Open the reset link and verify that it shows both password fields.
If either page shows only the layout, check the saved variants of its
[RBAC Widget](../../libs/modules/rbac/models/widget/README.md#upgrading-saved-variants)
and linked [Website Builder Widget](../../libs/modules/website-builder/models/widget/README.md#framework-presentation).
Keep any working Startup overrides. For retired base variants, update the
existing records through their owning SDKs and export the changes with the
standard dump.

After seed and before serving traffic, run the [administrator script](../../apps/api/README.md#creating-an-administrator)
twice without terminal input using a staging address you control. Both runs
must resolve to the same Subject with one administrator role link. Check that
a changed password survives and a removed role returns when the pair is
configured. Keep the delivery checks above for public sign-up.

If the rollout needs a rollback, pause new registrations and linking. Keep the
database migration and existing Identity links in place. Roll back to an API
revision that still requires email confirmation and pair it with the matching
Host and SDKs. Reopen signup after testing existing sign-in, code delivery and
both steps of registration.

### Upgrading from 0.0.337 to 0.0.339

Use [0.0.339](https://github.com/singlepagestartup/singlepagestartup/releases/tag/0.0.339)
for this upgrade. In `0.0.338`, the Ecommerce migration aggregate referenced the
removed `orders-to-billing-module-wallets:repository-migrate` target, so API
startup stopped and the release skipped the dependent services.
[PR #475](https://github.com/singlepagestartup/singlepagestartup/pull/475) removes
the retired migration and generation target references. Check the applied
migration journals if `0.0.338` already ran on the installation.

- The new [Subject balance reader](../../libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/billing/balance/index.ts)
  reads Wallet balances. The release does not carry over rows from the legacy
  `subjects-to-billing-module-currencies` relation. Reconcile balances by Subject
  and currency against available payment records and Wallet postings. Before
  cutover, get approval for a transfer that can be retried without double
  crediting or for another disposition of the balance. Any cleanup approved for
  one database applies only to that database.
- For payment providers that send callbacks, review their configured URLs and
  verify the provider's signature and acknowledgment in staging. The new
  [callback route](../../libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/index.ts)
  is `POST /api/rbac/subjects/ecommerce-module/orders/payment-intents/<provider>/webhook`.

## Docker image rollout

API startup applies consistency infrastructure migrations before model and
relation migrations, finishes seeding, and then starts the HTTP listener.
A failed migration or seed stops startup. The API service health check probes
its loopback `authentication/me` endpoint and requires a successful HTTP
response. The API stack template allows 30 minutes for startup. Compare that
allowance with the measured migration and seed time on staging before rollout.
The probe sends `Cache-Control: no-store`
so cache-version lookups cannot stall the liveness request. Without credentials,
the endpoint returns an empty session without querying subjects or identities.
With `start-first` updates, Swarm retains the previous API task until the new
task passes this check. Existing services must apply the API compose health
check once before an image with synchronous migrations is rolled out.

For production and preview, [the release workflow](../../.github/workflows/release.yml)
builds and publishes the image, then sends independent Portainer webhooks for
API, Host, LLM, MCP and Telegram. Each POST carries the published tag and
manifest digest. Each job ends when its HTTP request finishes, with a timeout
of 40 seconds. A failed request fails that job. The other requests can still
run.

Swarm pulls the image and manages startup, health checks and replacement.
GitHub Actions reports webhook delivery. Verify the running versions and
service health separately using [step 5 of the upgrade procedure](#upgrade-an-existing-deployment).
Services can switch versions in any order. Check that the new Host works with
the previous API during migrations and that existing clients work with the
new API. A Host that starts early can exhaust its cache warmup attempts
before the API is ready.

At the end of `api:db:seed`, the new API task clears the HTTP response cache
directly in KV if caching is enabled. The previous task can still serve
requests during this step. Responses cached during the overlap expire after
five minutes. If KV is unavailable, the seed logs
`api.seed.http-cache.clear-failed` and startup continues. Session and
rate-limit keys are outside the response cache.

Each `./start.sh host` starts a background [cache warmup](../../tools/runtime/warm-host.mjs).
The local Host, internal Host service and API must all report the image's
`NEXT_DEPLOYMENT_ID`. Host serves the ID on `/robots.txt`. The API returns
it on the health check with `X-SPS-Deployment-Probe: 1`. The runtime then
sends one operator POST to the internal Agent using `API_SERVICE_URL` and
`RBAC_SECRET_KEY`. It never forwards the key to Host or follows redirects.
Missing configuration skips warmup. The job checks readiness up to 390 times,
waiting ten seconds between attempts to cover an hour of API startup.
The POST has a 30-minute deadline,
including the wait for response headers while Agent visits the pages.
The site stays up if the warmup fails.

Look for `[host] Page cache warmup: finished` in the Host log. If readiness
times out, compare the image revisions and check internal service addresses.
For `agent-http-502`, check the Agent log for failed paths and check the API
and Redis before retrying. For `agent-timeout` or `request-failed`, check the API
log for `Host module page cache finished` or a stop reason. The crawl can
continue after Host disconnects. Confirm completion before starting another run. Verify the public
`/robots.txt` and `/sitemap.xml` separately. Internal requests do not fill
the public CDN cache. See [Agent warmup](../../libs/modules/agent/models/agent/README.md#host-cache-warmup).

The service deploy creates its Portainer webhook or retrieves the matching one
if the service already has a hook. A login failure or a mismatched hook stops
the play before publishing an update URL. The server and the deployer keep the
token-bearing files readable only by their owner (mode `0600`).

Several services may pull the same large image at once. For a manual rollout,
the standalone [Prepare Docker images workflow](../../.github/workflows/prepare-docker-images.yml)
can pull each unique image through Portainer in advance. It runs separately
from releases. Given a tag alone, this workflow and the Ansible playbook
resolve its digest in the registry before pulling. If cleanup removes a
prepared image, Swarm can fetch the pinned digest again.

The server's root cron job runs every five minutes. It removes stopped
containers, then removes all images without a container, including tagged
images. It uses the same lock as the direct deployment's image pull and skips a
run while the lock is held. Output goes to `/home/code/docker_image_prune.log`.
To update only Docker cleanup on a provisioned server, run
`ansible-playbook ./server/set_cron_jobs.yaml --tags docker_prune` from
`tools/deployer` with the target inventory.

The preparation job removes stopped containers and dangling images before the
pull. A failed pull is retried up to three times. When Docker reports
`no space left on device`, cleanup escalates from unused images older than one
day to all images not referenced by a container. Running containers, their
images, networks, and volumes are not removed. The same lock, cleanup, and
retry behavior is used by direct Ansible service deployments.

## Container user

The application image runs as the base image's `node` user, uid 1000 and gid
1000, which owns `/usr/src/app`. Two server paths outlive the containers and
must belong to the same uid:

- `/home/code/api_data`, the API upload directory, mounted at
  `apps/api/public/file-storage/dynamic`;
- `/home/code/api_private`, mounted outside the web root at
  `/var/lib/sps/private-files` and readable only by uid 1000;
- the `host_next_static` volume, which keeps the Next.js chunks of earlier
  releases.

On Ubuntu images uid 1000 is the first user account, `ubuntu` on Lightsail, so
uploads show that owner on the host.

`./api.sh up` creates `/home/code/api_data` with that owner, and `./host.sh up`
hands an existing `host_next_static` volume to it before deploying the stack.
Docker fills a new volume from the image, owner included.

Before upgrading an API that stores protected files in PostgreSQL, stop the old
API writers and run `./api.sh up` so the new stack has the private mount before
its migration starts. Include `/home/code/api_private` in database backups.

A server that already runs the stacks holds root-owned files in both paths.
Releases arrive through Portainer webhooks without running the plays, so give
both paths to uid 1000 once, before the first release that runs as `node`:

```bash
sudo chown -R 1000:1000 /home/code/api_data
sudo chown -R 1000:1000 "$(docker volume inspect --format '{{ .Mountpoint }}' host_next_static)"
```

Running `./api.sh up` and `./host.sh up` has the same effect. A container that
still runs as root keeps working after the change of owner. Without the first
command, uploads and deletions fail with `EACCES` while the API keeps serving;
without the second, the host container exits with `EACCES` during the static
sync, before Next.js starts.

The root `docker-compose.yaml` keeps its own `host_next_static` volume for local
builds, prefixed with the Compose project name. A local volume with root-owned
files needs the same `chown`, or removal.

`docker exec` into an application container opens a shell as `node`; add
`--user root` for administrative work inside the container.

## Next.js deployment skew protection

Host images are built with the Git commit SHA as the Next.js `deploymentId`.
Next.js uses it to detect requests from pages opened before a rolling
deployment and reload those pages when their server and client versions no
longer match.

Each image also contains an immutable copy of its `.next/static` directory.
Before the host starts, those files are merged into the persistent
`next_static` Docker volume. This keeps hashed chunks from previous deployments
available to browser tabs that were already open when the deployment began.

`NEXT_STATIC_RETENTION_DAYS` controls when unused chunks are removed. The
default is 30 days; set it to `0` to disable pruning.

Existing installations must run `tools/deployer/host.sh up` once after this
change so the host service is recreated with the persistent volume. Subsequent
image releases preserve and update the volume automatically.

## API admission and proxy addresses

The API limits writes in each process by default. All methods except GET,
HEAD and OPTIONS spend the general budgets. Session creation and OAuth
callbacks have separate limits even on GET. Profile and permission reads
skip the counters. The operator credential guard checks supplied secrets
on every method. Setting `RBAC_RATE_LIMIT_ENABLED=false` disables all these
limits, including password protection.

Each API replica has its own counters. A restart resets them. Set overrides
consistently across replicas and allow for traffic distribution when sizing
the limits. Blank `API_RATE_LIMIT_*` settings use the following defaults.

```dotenv
API_RATE_LIMIT_BURST_PER_SUBJECT=20000
API_RATE_LIMIT_MINUTE_PER_SUBJECT=120000
API_RATE_LIMIT_BURST_PER_ADDRESS=100000
API_RATE_LIMIT_MINUTE_PER_ADDRESS=600000
```

For local API startup, put overrides in `apps/api/.env` and restart API.
For GitHub Actions deployment, use repository secrets with these names for
production and the `PREVIEW_` prefix for preview. Both workflows pass the values
through the deployer into the API container. Existing explicit overrides remain
in effect.

The deployer publishes Traefik ports 80/443 in host mode, preserving the peer IP.
It uses `stop-first` updates because two tasks on the same node cannot bind those
ports simultaneously; updating Traefik on a single node causes a brief interruption.
Deploy Traefik as well as API when adopting this PR. An API-only image update does
not change an existing Swarm ingress publication.

Before rendering `api.env`, Ansible reads `traefik_overlay` and trusts its actual
subnets. With `USE_CLOUDFLARE_SSL=true`, both API and Traefik also trust the
[Cloudflare proxy ranges](https://www.cloudflare.com/ips/) recorded in their
templates. Review both copies when Cloudflare changes the published ranges.
The API port must remain internal to the overlay. Other containers on that
network are trusted infrastructure and must not be accessible to untrusted code.

`RBAC_RATE_LIMIT_TRUSTED_PROXY_CIDRS` overrides the API trust list for a custom
proxy topology. List only the actual proxy subnets, never `0.0.0.0/0` or `::/0`.
Configure Traefik's `forwardedHeaders.trustedIPs` separately if another upstream
proxy replaces Cloudflare. Local API startup has an empty list by default and
uses the socket address. A missing or malformed forwarding entry cannot remove
the address budget; a wrong topology may instead group visitors into one budget.

The first exceeded counter in a window emits `rate_limit.exceeded`, including
`scope`, `subjectId` or IP prefix, route pattern, method, `requestId` and retry
delay. The IP marker identifies a network, not necessarily a person. JWTs,
passwords, email addresses, query strings and request bodies are absent. Repeated
429 responses do not generate error diagnostics or Telegram messages. The first
wrong operator credential is logged once per window. Keep `LOG_LEVEL=warn` or
more verbose to retain these warnings; production uses the existing Pino/journald
logging setup and retention policy.

Use the service tag from [Finding an API error](#finding-an-api-error):

```bash
sudo journalctl -t "$tag" --since '1 hour ago' --no-pager -o cat |
  jq -Rc 'fromjson? | objects | select(.event == "rate_limit.exceeded")'
```

To locate a particular Subject, add `and .subjectId == $id` to the predicate
and pass `--arg id "$subject_id"` to jq. Clients receiving HTTP 429 should
wait for the interval in `Retry-After`. The counters expire automatically.
Account status stays unchanged. Redis still stores aggregate security
summaries. The default limiter makes its decision in memory. See
[RBAC rate limits](../../libs/modules/rbac/models/subject/README.md#rate-limits)
for window sizes and capacity limits.

A new environment setting must be passed through both production and preview
sections of `.github/workflows/ansible.yml`, `api.sh`, and `api/api.env.j2`.
The four API budgets and proxy CIDRs follow that complete path.

## Shared outgoing notification limits

API and Telegram services share Redis admission for outbound notifications.
The rate settings and retry behavior are documented in
[Notification delivery](../../libs/modules/notification/models/notification/README.md#delivery-retries-and-provider-limits).
Use the same Redis instance and Telegram settings on every replica. Deployment
now passes `REDIS_PASSWORD` and `REDIS_PORT` into the Telegram environment too.
For an existing local checkout, copy the API's `KV_PROVIDER`, `KV_HOST`, `KV_PORT`,
`KV_USERNAME` and `KV_PASSWORD` values into `apps/telegram/.env` without committing
secrets. New checkouts receive them through `apps/telegram/create_env.sh`.

Before deploying this change, add `ses:GetSendQuota` on resource `*` to an existing
SES IAM identity; `aws/ses_policy.j2` includes it for installations managed by the
deployer. Existing deployments that skip IAM provisioning need this permission
updated separately. Missing quota permission stops SES delivery rather than
assuming an unlimited account. `NOTIFICATION_SES_MESSAGES_PER_SECOND=0` reads
the account's rate; a positive value sets a lower application cap.

Enable the existing Agent action `notification-module-topics-send-all` with an
appropriate cron interval for durable retries. No seed or new schedule is created
automatically. `notification.delivery.deferred` logs contain Notification ID,
failure count and next attempt time, without recipient addresses or message text.
Use the Notification admin list for `new`/`sent`/`error` status. These settings
have not been applied to production by this code change.
