#!/usr/bin/env bash
set -euo pipefail

case "${BASELINE:?}" in
  3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169) rates=false ;;
  a92ff3dd80e5f9516c8f0de01d97708252fb981b) rates=true ;;
  *) echo "Unexpected baseline $BASELINE" >&2; exit 1 ;;
esac
cd "${GITHUB_WORKSPACE:?}"
head_revision=$(git rev-parse HEAD)
artifacts="${RUNNER_TEMP:?}/ci448-rehearsal"
mkdir -p "$artifacts"
manifest="$RUNNER_TEMP/ci448-before.json"
export PGHOST="${DATABASE_HOST:?}" PGPORT="${DATABASE_PORT:?}" PGUSER="${DATABASE_USERNAME:?}"
export PGDATABASE="${DATABASE_NAME:?}" PGPASSWORD="${DATABASE_PASSWORD:?}"

# Use each revision's migrate.sh and the exact serial commands/cwds declared by
# its Nx projects. Avoid starting Nx again for each of the 200+ nested targets.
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
query() {
  psql -X -w -v ON_ERROR_STOP=1 "$@"
}

git fetch --no-tags --depth=1 origin "$BASELINE"
# Both baseline lockfiles match the candidate; preserve node_modules and the isolated service environment.
git diff --exit-code "$BASELINE" "$head_revision" -- package.json package-lock.json
git switch --detach "$BASELINE"
migrate baseline

query -v has_rates="$rates" <<'SQL'
BEGIN;
INSERT INTO sps_bg_currency (slug, symbol, title, admin_title, minor_unit_digits)
  VALUES ('ci448-base','T','Token','Token',8) RETURNING id AS base \gset
INSERT INTO sps_bg_currency (slug, symbol, title, admin_title, minor_unit_digits)
  VALUES ('ci448-quote','R','Reference','Reference',2) RETURNING id AS quote \gset
INSERT INTO sps_bg_currency (slug, symbol, title, admin_title)
  VALUES ('ci448-third','X','Historic','Historic') RETURNING id AS third \gset
INSERT INTO sps_rc_subject (slug) VALUES ('ci448-payer') RETURNING id AS payer \gset
INSERT INTO sps_rc_subject (slug) VALUES ('ci448-worker') RETURNING id AS worker \gset
INSERT INTO sps_ee_store (slug, admin_title) VALUES ('ci448-store','Fixture store') RETURNING id AS store \gset
INSERT INTO sps_bg_wallet DEFAULT VALUES RETURNING id AS payer_wallet \gset
INSERT INTO sps_bg_wallet DEFAULT VALUES RETURNING id AS worker_wallet \gset
INSERT INTO sps_bg_wallet DEFAULT VALUES RETURNING id AS second_wallet \gset
INSERT INTO sps_rc_subject_wallet(subject_id, wallet_id, variant)
  VALUES (:'payer', :'payer_wallet','default'), (:'worker', :'worker_wallet','default'), (:'payer', :'second_wallet','secondary');
INSERT INTO sps_bg_wallet_currency(wallet_id,currency_id,amount) VALUES
  (:'payer_wallet', :'base', 99999999999999999999999998.123456789012),
  (:'payer_wallet', :'quote', 15.75), (:'worker_wallet', :'base', 12.25), (:'second_wallet', :'quote', 0);
SELECT gen_random_uuid() AS task \gset
INSERT INTO sps_bg_transaction(store_id,task_id,actor_id,sender_id,recipient_id,currency_id,operation_key,purpose,kind,state,amount,budget,run_budget,provider_work)
  VALUES (:'store',:'task',:'payer',:'payer',:'worker',:'base','ci448-open','agent-work','reserve','held',
    12345678901234567890123456.123456789012,99999999999999999999999999.999999999999,
    99999999999999999999999999.999999999999,'{"state":"unknown","provider":"openai","providerRequestId":"ci448-open"}')
  RETURNING id AS held \gset
INSERT INTO sps_bg_transaction(store_id,task_id,actor_id,sender_id,recipient_id,currency_id,operation_key,purpose,kind,state,amount,settlement)
  VALUES (:'store',:'task',:'payer',:'payer',:'worker',:'base','ci448-settled','agent-work','reserve','settled',12,
    '{"workAmount":"8.000000000001","providerAmount":"3"}') RETURNING id AS settled \gset
INSERT INTO sps_bg_transaction(store_id,task_id,actor_id,sender_id,recipient_id,currency_id,operation_key,purpose,kind,state,amount,reservation_id)
  VALUES (:'store',:'task',:'payer',:'payer',:'worker',:'base','ci448-receipt','agent-work','transfer','posted',8.000000000001,:'settled')
  RETURNING id AS receipt \gset
INSERT INTO sps_bg_transaction_wallet(transaction_id,sender_wallet_id,recipient_wallet_id,currency_id)
  VALUES (:'held',:'payer_wallet',:'worker_wallet',:'base'),(:'settled',:'payer_wallet',:'worker_wallet',:'base'),
    (:'receipt',:'payer_wallet',:'worker_wallet',:'base');

INSERT INTO sps_ee_order DEFAULT VALUES RETURNING id AS order_id \gset
INSERT INTO sps_ee_product (slug,admin_title) VALUES ('ci448-product','Three units') RETURNING id AS product \gset
INSERT INTO sps_ee_os_to_ps_d4c (or_id,pt_id,quantity) VALUES (:'order_id',:'product',3);
INSERT INTO sps_bg_invoice (status,amount) VALUES ('succeeded',12345.12345678);
INSERT INTO sps_bg_pt_it (status,amount) VALUES ('succeeded',12345.12345678);
INSERT INTO sps_f_s_file (file,slug,admin_title) VALUES ('ci448-receipt.pdf','ci448-receipt','Receipt') RETURNING id AS file_id \gset
INSERT INTO sps_ee_os_to_fe_se_me_fs_b06 (or_id,fe_se_me_fe_id,variant) VALUES (:'order_id',:'file_id','receipt-default');

\if :has_rates
UPDATE sps_bg_currency SET rate_provider='simulated',rate_quote_currency_id=:'quote',
  rate_fetch_enabled=true,rate_fetch_interval_seconds=300,
  rate_fetch_checkpoint=jsonb_build_object('provider','simulated','quoteCurrencyId',:'quote'::text,
    'through','2026-03-01T00:00:00Z','pendingThrough','2026-03-02T00:00:00Z') WHERE id=:'base';
UPDATE sps_bg_currency SET rate_provider='simulated',rate_quote_currency_id=:'base',
  rate_fetch_enabled=false,rate_fetch_interval_seconds=3600,
  rate_fetch_checkpoint=jsonb_build_object('provider','obsolete','quoteCurrencyId',:'base'::text,
    'through','2026-03-01T00:00:00Z') WHERE id=:'quote';
INSERT INTO sps_bg_currency_rate(base_currency_id,quote_currency_id,provider,observed_at,rate) VALUES
  (:'base',:'quote','simulated','2026-03-01T00:00:00Z',92.1234567890123456789123456789),
  (:'quote',:'base','simulated','2026-03-01T00:00:00Z',0.010855),
  (:'base',:'third','historical','2026-02-01T00:00:00Z',0.000000000000000003);
\endif
COMMIT;
SQL

git switch --detach "$head_revision"
bun --cwd apps/api src/db/wallet-cutover.ts prepare "$manifest"
for stage in first-upgrade second-upgrade; do
  migrate "$stage"
  bun --cwd apps/api src/db/wallet-cutover.ts verify "$manifest"
  npx nx run @sps/providers-db:consistency-check > "$artifacts/$stage-consistency.log" 2>&1 || {
    tail -45 "$artifacts/$stage-consistency.log"
    exit 1
  }
  query -v has_rates="$rates" <<'SQL'
DO $$
BEGIN
  IF EXISTS(SELECT FROM sps_bg_wallet WHERE currency_mode IS NOT NULL OR allowed_currency_ids IS NOT NULL)
    OR EXISTS(SELECT FROM sps_bg_transaction WHERE operation_type IS NOT NULL OR wallet_posting IS NOT NULL OR work_funding IS NOT NULL) THEN
    RAISE EXCEPTION 'Migration supplied new policy or terms for a legacy wallet or transaction';
  END IF;
  IF (SELECT count(*) FROM sps_bg_transaction WHERE operation_key='ci448-open' AND state='held' AND provider_work->>'state'='unknown') <> 1
    OR (SELECT count(*) FROM sps_ee_os_to_ps_d4c WHERE quantity=3) <> 1 THEN
    RAISE EXCEPTION 'Missing held work or integer product quantity';
  END IF;
END $$;
\if :has_rates
DO $$
DECLARE base uuid; quote uuid;
BEGIN
  SELECT id INTO STRICT base FROM sps_bg_currency WHERE slug='ci448-base';
  SELECT id INTO STRICT quote FROM sps_bg_currency WHERE slug='ci448-quote';
  IF (SELECT count(*) FROM sps_bg_currency_pair) <> 2
    OR (SELECT count(*) FROM sps_bg_currency_rate_source) <> 3
    OR (SELECT count(*) FROM sps_bg_currency_rate_source WHERE enabled) <> 1
    OR (SELECT count(*) FROM sps_bg_currency_rate_source WHERE base_currency_id=base AND quote_currency_id=quote AND provider='simulated'
          AND enabled AND interval_seconds=300 AND through='2026-03-01T00:00:00Z' AND pending_through='2026-03-02T00:00:00Z') <> 1
    OR (SELECT count(*) FROM sps_bg_currency_rate_source WHERE base_currency_id=quote AND quote_currency_id=base AND provider='simulated'
          AND NOT enabled AND interval_seconds=3600 AND through IS NULL AND pending_through IS NULL) <> 1
    OR (SELECT count(*) FROM sps_bg_currency_rate_source WHERE provider='historical' AND NOT enabled AND through IS NULL) <> 1
    OR (SELECT count(*) FROM sps_bg_currency_rate r JOIN sps_bg_currency_pair p ON p.id=r.pair_id
          WHERE r.price_kind='reference' AND least(r.base_currency_id,r.quote_currency_id)=least(p.base_currency_id,p.quote_currency_id)
          AND greatest(r.base_currency_id,r.quote_currency_id)=greatest(p.base_currency_id,p.quote_currency_id)) <> 3 THEN
    RAISE EXCEPTION 'Historical directions, sources, schedule or cursor failed migration';
  END IF;
END $$;
\else
DO $$
BEGIN
  IF EXISTS(SELECT FROM sps_bg_currency_rate) OR EXISTS(SELECT FROM sps_bg_currency_rate_source) OR EXISTS(SELECT FROM sps_bg_currency_pair) THEN
    RAISE EXCEPTION 'Unexpected rates after migrating a database without schedules or observations';
  END IF;
END $$;
\endif
SQL
  query -Atc "select row_to_json(s)::text from (select * from sps_bg_currency_pair order by id) s" > "$RUNNER_TEMP/$stage.pairs"
  query -Atc "select row_to_json(s)::text from (select * from sps_bg_currency_rate_source order by id) s" > "$RUNNER_TEMP/$stage.sources"
done
cmp "$RUNNER_TEMP/first-upgrade.pairs" "$RUNNER_TEMP/second-upgrade.pairs"
cmp "$RUNNER_TEMP/first-upgrade.sources" "$RUNNER_TEMP/second-upgrade.sources"
echo "Verified both migrations, both consistency checks, historical rows and stable schedule IDs for $BASELINE."
