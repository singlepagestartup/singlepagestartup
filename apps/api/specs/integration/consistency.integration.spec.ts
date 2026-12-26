/**
 * BDD Suite: Consistency storage in PostgreSQL.
 * Given registered queries and database writes that can overlap.
 * When clients renew leases or replay changes.
 * Then responses reflect the committed leases and dependency versions.
 */
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";

it("captures direct SQL and cascades atomically, and delivers both commit orders", () => {
  const namespace = "consistency_capture_" + randomUUID().replaceAll("-", "");
  // This child can be killed before its finally block. The test owns the schema.
  const script = String.raw`
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { mock } from "bun:test";
import { setTimeout as delay } from "node:timers/promises";
import { drizzle } from "drizzle-orm/postgres-js";
import { pgSchema, uuid, text } from "drizzle-orm/pg-core";
import * as config from "@sps/shared-backend-database-config";
import { reconcileCapture } from "./libs/shared/backend/database/config/src/lib/migrate/capture";
import { CONSISTENCY_COLLECTION_SHARDS } from "@sps/shared-utils";
import {
  scopeDependencyKey,
  consistencyContext,
  trackRepositoryRead,
} from "./libs/shared/backend/api/src/lib/repository/database/context";
import {
  createConsistencyRuntime,
  consistencyAuth,
} from "./libs/shared/backend/api/src/lib/mutation-effects/consistency";
import { captureFunctionsSQL } from "./tools/plugins/sps-generator-plugin/src/utils/consistency-migrations";

const namespace = "${namespace}";
const client = config.getPostgresClient();
// Keep the real dispatch and capture logic, while isolating the fixture's
// journal and subscriptions from any pending work in the development store.
function redirect(statement) {
  return statement
    .replaceAll('"sps_consistency"', '"' + namespace + '"')
    .replaceAll("sps_consistency.", namespace + ".")
    .replaceAll("pg_notify('sps_consistency", "pg_notify('" + namespace);
}

function scoped(connection) {
  const sql = (strings, ...values) => {
    const translated = strings.map(redirect);
    translated.raw = translated;
    return connection(translated, ...values);
  };
  sql.options = connection.options;
  sql.unsafe = (statement, ...args) => connection.unsafe(redirect(statement), ...args);
  sql.begin = (mode, callback) => {
    const run = async (tx) => {
      await tx.unsafe("SET LOCAL lock_timeout = '4s'");
      return (callback ?? mode)(scoped(tx));
    };
    return callback ? connection.begin(mode, run) : connection.begin(run);
  };
  return sql;
}

const pg = scoped(client);
const parent = namespace + ".parent";
const child = namespace + ".child";
const descriptor = {
  resource: child,
  topic: "fixture.messages",
  columns: { id: "id", threadId: "thread_id", body: "body" },
};
const catalog = [{ resource: parent, topic: "fixture.parents", columns: { id: "id" } }, descriptor];
// This process represents a two-resource application. Use the actual store,
// coverage checks and delivery protocol against its own database namespace.
const database = { ...config };
mock.module("@sps/shared-backend-database-config", () => ({
  ...database,
  getPostgresClient: () => pg,
  readCaptureCatalog: async () => catalog,
}));
const { ConsistencyStore } = await import("@sps/providers-db/consistency");
const store = new ConsistencyStore();
const thread = randomUUID(),
  message = randomUUID();
const key = scopeDependencyKey(child, "thread_id", thread);
const resetKey = child + "|reset";
const auth = consistencyAuth("");

async function waitFor(observe, failure) {
  const deadline = performance.now() + 5000;
  do {
    if (await observe()) return;
    await delay(30);
  } while (performance.now() < deadline);
  assert.fail(failure);
}

async function installFixture() {
  await client.unsafe('CREATE SCHEMA "' + namespace + '"');
  for (const table of ["state", "resource", "generation", "query", "outbox", "delivery"]) {
    await client.unsafe(
      'CREATE TABLE "' + namespace + '"."' + table + '" (LIKE sps_consistency."' + table + '" INCLUDING ALL)',
    );
  }
  await pg.unsafe(captureFunctionsSQL());
  const initial = await store.status();
  const [fixture] = await client.unsafe("SELECT value FROM " + namespace + ".state WHERE id='epoch'");
  assert.equal(initial.epoch, fixture.value, "Refusing to write outside the fixture schema");
  await pg.unsafe("CREATE TABLE " + parent + " (id uuid PRIMARY KEY)");
  await pg.unsafe(
    "CREATE TABLE " +
      child +
      " (id uuid PRIMARY KEY, thread_id uuid REFERENCES " +
      parent +
      "(id) ON DELETE CASCADE, body text)",
  );
  for (const { resource, topic, columns } of catalog) {
    await pg.unsafe("SELECT sps_consistency.install_capture($1,$2,$3::text::jsonb)", [
      resource,
      topic,
      JSON.stringify(columns),
    ]);
  }
  return initial;
}

async function observeFirstMessage() {
  const Table = pgSchema(namespace).table("child", {
    id: uuid("id"),
    threadId: uuid("thread_id"),
    body: text("body"),
  });
  const scope = {
    dependencies: new Map(),
    resources: new Set(),
    complete: true,
    isCovered: () => store.covered(child),
  };
  await consistencyContext.run(scope, () =>
    trackRepositoryRead(Table, drizzle(pg), { and: [{ column: "threadId", method: "eq", value: thread }] }),
  );
  assert.equal(scope.dependencies.get(key), "0");
  const emptyThread = (dependencies) =>
    store.register({
      auth,
      identity: "empty thread",
      dependencies: Object.fromEntries(dependencies),
    });
  const ref = await emptyThread(scope.dependencies);
  const same = await emptyThread([...scope.dependencies].reverse());
  assert.equal(same.ref, ref.ref, "unchanged concurrent reads reuse a private capability");
  const renewed = await store.renew([ref.ref], auth);
  assert(renewed.renewedRefs.includes(ref.ref));
  await pg.unsafe("INSERT INTO " + parent + "(id) VALUES($1)", [thread]);
  await pg.unsafe("INSERT INTO " + child + "(id,thread_id,body) VALUES($1,$2,$3)", [
    message,
    thread,
    "initial",
  ]);
  assert.deepEqual(await store.changed([ref.ref], auth), [ref.ref]);
  return [...scope.dependencies.keys()];
}

async function verifySubscribers(initial, keys) {
  // Private subscriptions do not need a connection to the HTTP response cache.
  const runtime = () =>
    createConsistencyRuntime({
      store,
      verifyAuthorization: async () => {},
      cache: { get: async () => null, set: async () => {}, delByPrefix: async () => {} },
    });
  const runtimeA = runtime(),
    runtimeB = runtime();
  const fresh = await store.register({
    auth,
    identity: "two sessions",
    dependencies: await store.versions(keys),
  });
  async function subscribe(runtime, cursor) {
    const frames = [];
    const socket = { send: (message) => frames.push(JSON.parse(message)), close: () => {} };
    await runtime.receive(
      socket,
      JSON.stringify({
        type: "subscribe",
        refs: [fresh.ref],
        cursor,
        epoch: initial.epoch,
      }),
    );
    return frames;
  }
  const framesA = await subscribe(runtimeA, initial.cursor);
  const framesB = await subscribe(runtimeB, initial.cursor);
  await pg.unsafe("UPDATE " + child + " SET body=$1 WHERE id=$2", ["two sessions", message]);
  await waitFor(async () => {
    await runtimeA.tick();
    await runtimeB.tick();
    return [framesA, framesB].every((frames) =>
      frames.some((frame) => frame.type === "invalidate" && frame.refs.includes(fresh.ref)),
    );
  }, "Both sessions must see the committed message change");
  // A reconnect with an old GET baseline must reconcile even after cursor advancement.
  const reconnected = await subscribe(runtimeA, (await store.status()).cursor);
  assert(reconnected.some((frame) => frame.type === "resync" && frame.refs.includes(fresh.ref)));
  assert.deepEqual(await store.changed([fresh.ref], "different subject"), [fresh.ref]);
  await pg.unsafe("DELETE FROM sps_consistency.query WHERE ref=$1", [fresh.ref]);
}

async function verifyRollback() {
  const before = (await store.versions([key]))[key];
  const rollback = new Error("rollback");
  await assert.rejects(
    pg.begin(async (tx) => {
      await tx.unsafe("UPDATE " + child + " SET body=$1 WHERE id=$2", ["rollback", message]);
      throw rollback;
    }),
    (error) => error === rollback,
  );
  assert.equal((await store.versions([key]))[key], before);
}

async function verifyCommitOrder() {
  const earlyThread = randomUUID();
  const earlyKey = scopeDependencyKey(child, "thread_id", earlyThread);
  const shard = (id) => createHash("sha256").update(id).digest()[0] % CONSISTENCY_COLLECTION_SHARDS;
  const lateId = randomUUID();
  const earlyId = Array.from({ length: 64 }, () => randomUUID()).find((id) => shard(id) !== shard(lateId));
  assert(earlyId, "Concurrent writers require independent collection shards");

  // Read only events after the two-session update. Otherwise that update
  // would also satisfy the assertion for the late writer's thread.
  const cursor = (await store.status()).cursor;
  const insert = "INSERT INTO " + child + "(id,thread_id,body) VALUES($1,$2,$3)";
  const earlyCursor = await pg.begin(async (late) => {
    await late.unsafe(insert, [lateId, thread, "late"]);
    // The second connection must commit before this transaction returns.
    await pg.begin(async (early) => {
      await early.unsafe("INSERT INTO " + parent + "(id) VALUES($1)", [earlyThread]);
      await early.unsafe(insert, [earlyId, earlyThread, "early"]);
    });
    let sequence;
    await waitFor(async () => {
      await store.dispatch();
      const page = await store.events(cursor);
      assert(!page.some((event) => event.keys.includes(key)), "Uncommitted changes escaped");
      sequence = page.find((event) => event.keys.includes(earlyKey))?.sequence;
      return sequence;
    }, "The independent writer must publish before the first transaction commits");
    return sequence;
  });
  let lateCursor;
  await waitFor(async () => {
    await store.dispatch();
    const page = await store.events(earlyCursor);
    lateCursor = page.find((event) => event.keys.includes(key))?.sequence;
    return lateCursor;
  }, "The late commit must reach clients already past the early writer");
  return { cursor, earlyCursor, lateCursor, earlyId, earlyKey };
}

async function verifyCascade() {
  const previous = (await store.versions([key]))[key];
  await pg.unsafe("DELETE FROM " + parent + " WHERE id=$1", [thread]);
  const remaining = await pg.unsafe("SELECT id FROM " + child + " WHERE thread_id=$1", [thread]);
  assert.equal(remaining.length, 0, "Cascading a delete must remove every message in the thread");
  assert(BigInt((await store.versions([key]))[key]) > BigInt(previous));
  await store.dispatch();
}

async function verifyMigrationRetry(earlyId, earlyKey) {
  await reconcileCapture(pg, descriptor, "initial");
  const baseline = (await store.versions([resetKey]))[resetKey];
  // Reapplying an unchanged revision must neither interrupt an active writer
  // nor invalidate subscribers before the edit actually commits.
  const subscriber = await store.register({
    auth,
    identity: "watch an edit during a migration retry",
    dependencies: await store.versions([earlyKey, resetKey]),
  });
  await pg.begin(async (writer) => {
    await writer.unsafe("UPDATE " + child + " SET body=$1 WHERE id=$2", ["in progress", earlyId]);
    await reconcileCapture(pg, descriptor, "initial");
    assert.deepEqual(await store.changed([subscriber.ref], auth), []);
  });
  assert.equal((await store.versions([resetKey]))[resetKey], baseline);
  assert.deepEqual(await store.changed([subscriber.ref], auth), [subscriber.ref]);
  return baseline;
}

async function verifyNewField(baseline) {
  await pg.unsafe("ALTER TABLE " + child + " ADD COLUMN client_reference uuid");
  descriptor.columns.clientReference = "client_reference";
  await assert.rejects(store.assertCoverage([descriptor]), /Consistency migrations required/);
  await reconcileCapture(pg, descriptor, "new-field");
  await store.assertCoverage([descriptor]);
  assert.equal(BigInt((await store.versions([resetKey]))[resetKey]), BigInt(baseline) + 1n);
  await pg.unsafe("INSERT INTO " + child + "(id,client_reference) VALUES ($1,$2)", [randomUUID(), message]);
  const fieldKey = scopeDependencyKey(child, "client_reference", message);
  assert.equal((await store.versions([fieldKey]))[fieldKey], "1");
}

async function verifyRetiredResource() {
  const retiredResource = namespace + ".retired";
  await pg.unsafe(
    "INSERT INTO sps_consistency.resource(resource,topic,columns) VALUES($1,$2,$3::text::jsonb)",
    [retiredResource, "fixture.retired", "{}"],
  );
  assert.equal(await store.assertCoverage(), catalog.length);
  await pg.unsafe("CREATE TABLE " + retiredResource + "(id uuid primary key)");
  await assert.rejects(store.assertCoverage(), (error) => error.message.includes(retiredResource));
  await pg.unsafe("DROP TABLE " + retiredResource);
}

async function verifyDocumentRetention() {
  const tag = "sps:q:" + "d".repeat(64);
  const registered = await store.register({
    auth, identity: "guest page", dependencies: { [key]: "0" }, tags: ["/items", tag],
  });
  const ref = registered.ref;
  const [row] = await pg.unsafe(
    "SELECT retain_until > now() + interval '48 hours 10 minutes' AS retained, " +
    "expires_at < now() + interval '6 minutes' AS short_lease FROM sps_consistency.query WHERE ref = $1", [ref],
  );
  assert(row.retained && row.short_lease, "An old detail can be used to build a new page without extending its subscription");
  // The new Host can start while the previous API still registers short-lived tags.
  await pg.unsafe(
    "UPDATE sps_consistency.query SET expires_at = now() - interval '12 hours', " +
    "retain_until = now() + interval '2 minutes' WHERE ref = $1", [ref],
  );
  await store.cleanup();
  const [upgraded] = await pg.unsafe(
    "SELECT retain_until > now() + interval '36 hours' AS covered FROM sps_consistency.query WHERE ref = $1", [ref],
  );
  assert(upgraded.covered, "A document built during rollout must keep receiving invalidations");
  await pg.unsafe(
    "UPDATE sps_consistency.query SET expires_at = now() - interval '23 hours', " +
    "retain_until = retain_until - interval '11 hours' WHERE ref = $1", [ref],
  );
  await store.cleanup();
  assert.equal((await store.queries([ref], auth)).length, 0);
  // Another page shares a path with the retained page. A different
  // dependency must not trigger revalidation, even with a live lease.
  await store.register({
    auth, identity: "second page", dependencies: { [key]: "1" }, tags: ["/items", "second-page"],
  });
  await store.register({
    auth, identity: "unrelated page", dependencies: { [randomUUID()]: "0" }, tags: ["unrelated-page"],
  });
  const legacy = await store.register({
    auth, identity: "legacy page", dependencies: { [key]: "0" }, tags: ["legacy-page"],
  });
  // A legacy registration awaiting repair must not block other pages.
  await pg.unsafe(
    "UPDATE sps_consistency.query SET tags = to_jsonb(tags::text) WHERE ref = $1", [legacy.ref],
  );
  await pg.unsafe(
    "INSERT INTO sps_consistency.outbox(id,operation_id,keys) VALUES($1,$2,$3::text::jsonb)",
    [randomUUID(),randomUUID(),JSON.stringify([key])],
  );
  const invalidated = [];
  await store.dispatch(async (tags) => invalidated.push(...tags));
  assert(invalidated.includes(tag), "A write after 23 hours must still expire the public page");
  assert(invalidated.includes("second-page"));
  assert.equal(invalidated.filter((value) => value === "/items").length, 1);
  assert(!invalidated.includes("unrelated-page"));
}

async function verifyMaintenanceReset(initial) {
  await waitFor(async () => {
    await store.dispatch();
    return (await store.diagnostics()).pending === 0;
  }, "The fixture must finish dispatch before its maintenance reset");
  const prior = (await store.versions([resetKey]))[resetKey];
  await store.register({
    auth: "actor",
    identity: "maintenance",
    dependencies: { [resetKey]: prior },
    tags: ["fixture-tag"],
  });
  const unavailable = new Error("Next unavailable");
  await assert.rejects(
    store.reset(async () => {
      throw unavailable;
    }),
    (error) => error === unavailable,
  );
  assert.equal((await store.status()).epoch, initial.epoch);
  const epoch = await store.reset(async (tags) => {
    assert(tags.includes("fixture-tag"));
    assert(tags.includes("unrelated-page"));
    assert.equal(tags.filter((value) => value === "/items").length, 1);
  });
  assert.notEqual(epoch, initial.epoch);
  assert.equal((await store.status()).epoch, epoch);
  assert.equal(BigInt((await store.versions([resetKey]))[resetKey]), BigInt(prior) + 1n);
  assert.equal((await store.diagnostics()).pending, 1);
  assert.equal((await store.diagnostics()).retained_refs, 0);
}

async function step(action, ...args) {
  console.error("Consistency fixture: " + action.name);
  return action(...args);
}

try {
  const initial = await step(installFixture);
  const keys = await step(observeFirstMessage);
  await step(verifySubscribers, initial, keys);
  await step(verifyRollback);
  const { earlyId, earlyKey, ...cursors } = await step(verifyCommitOrder);
  await step(verifyCascade);
  const baseline = await step(verifyMigrationRetry, earlyId, earlyKey);
  await step(verifyNewField, baseline);
  await step(verifyRetiredResource);
  await step(verifyDocumentRetention);
  await step(verifyMaintenanceReset, initial);
  console.log(JSON.stringify(cursors));
} finally {
  console.error("Consistency fixture: closing fixture connection");
  await client.end({ timeout: 1 });
  console.error("Consistency fixture: connection closed");
}
`;
  try {
    const report = runPostgres(script).trim();
    if (!report)
      throw new Error("Bun exited without reporting the delivery cursors");
    const { cursor, earlyCursor, lateCursor } = JSON.parse(report);
    expect(BigInt(earlyCursor)).toBeGreaterThan(BigInt(cursor));
    expect(BigInt(lateCursor)).toBeGreaterThan(BigInt(earlyCursor));
  } finally {
    runPostgres(String.raw`
import { getPostgresClient } from "@sps/shared-backend-database-config";
import assert from "node:assert/strict";
const pg = getPostgresClient();
try {
  await pg.unsafe('DROP SCHEMA IF EXISTS "${namespace}" CASCADE');
  const [check] = await pg.unsafe("SELECT to_regnamespace($1) IS NULL AS removed", ["${namespace}"]);
  assert.equal(check.removed, true);
} finally {
  await pg.end({ timeout: 1 });
}
`);
  }
}, 40000);

it("invalidates only the affected permission paths and restores their versions on rollback", () => {
  const result = runPostgres(String.raw`
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { getDrizzle, getPostgresClient } from "@sps/shared-backend-database-config";
import { ConsistencyStore } from "@sps/providers-db/consistency";
import { Table } from "@sps/rbac/models/permission/backend/repository/database";
import { consistencyContext, trackRepositoryRead } from "./libs/shared/backend/api/src/lib/repository/database/context";

const db = getDrizzle({});
const store = new ConsistencyStore();
const rollback = new Error("rollback fixture");
const path = "/api/fixture/путь|" + randomUUID();
const nextPath = path + "/changed";
const unrelated = path + "/unrelated";
const grant = {type: "HTTP", method: "GET", path};

async function watch(connection, target) {
  const state = {
    complete: true, dependencies: new Map(), resources: new Set(),
    isCovered: (resource) => store.covered(resource),
  };
  const and = Object.entries({...grant, path:target}).map(([column,value]) => ({
    column, value, method: "eq",
  }));
  await consistencyContext.run(state, () => trackRepositoryRead(Table, connection, {and}));
  assert.equal(state.complete, true, "Permission reads must be eligible for invalidation");
  return state.dependencies;
}

try {
  const missing = await watch(db, path);
  const destination = await watch(db, nextPath);
  await assert.rejects(db.transaction(async (tx) => {
    const [row] = await tx.insert(Table).values(grant).returning({id:Table.id});
    const present = await watch(tx, path);
    assert.notDeepEqual(present, missing, "A new permission must invalidate a cached denial");
    await tx.insert(Table).values({...grant, path:unrelated});
    assert.deepEqual(await watch(tx, path), present);
    assert.deepEqual(await watch(tx, nextPath), destination);

    await tx.update(Table).set({path:nextPath}).where(eq(Table.id, row.id));
    const moved = await watch(tx, nextPath);
    const retired = await watch(tx, path);
    assert.notDeepEqual(retired, present, "The old path must lose its grant");
    assert.notDeepEqual(moved, destination, "The new path must lose its cached denial");
    await tx.update(Table).set({deletedAt:new Date()}).where(eq(Table.id,row.id));
    const hidden=await watch(tx,nextPath);
    assert.notDeepEqual(hidden,moved,"Removing a grant must invalidate that path");
    assert.deepEqual(await watch(tx,path),retired);
    await tx.update(Table).set({deletedAt:null}).where(eq(Table.id,row.id));
    const restored=await watch(tx,nextPath);
    assert.notDeepEqual(restored,hidden,"Restoring a grant must invalidate a cached denial");
    assert.deepEqual(await watch(tx,path),retired);
    await tx.delete(Table).where(eq(Table.id, row.id));
    assert.notDeepEqual(await watch(tx, nextPath), restored);
    assert.deepEqual(await watch(tx, path), retired);
    throw rollback;
  }), (error) => error === rollback);

  assert.deepEqual(await watch(db, path), missing);
  assert.deepEqual(await watch(db, nextPath), destination);
  const remaining = await db.select({path:Table.path}).from(Table)
    .where(inArray(Table.path, [path, nextPath, unrelated]));
  console.log(JSON.stringify(remaining));
} finally {
  await getPostgresClient().end();
}
`);
  expect(JSON.parse(result)).toEqual([]);
}, 40000);

function runPostgres(script: string) {
  const result = spawnSync(
    "bun",
    [
      "--tsconfig-override",
      "tsconfig.base.json",
      "--env-file=apps/api/.env",
      "--eval",
      script,
    ],
    {
      cwd: resolve(__dirname, "../../../.."),
      encoding: "utf8",
      timeout: 30000,
    },
  );
  if (result.error) {
    const stage = result.stderr?.match(/^Consistency fixture: .+$/gm)?.at(-1);
    throw new Error(
      ["PostgreSQL test process failed", result.error.message, stage]
        .filter(Boolean)
        .join(" — "),
    );
  }
  if (result.status !== 0) {
    const exit = result.signal ?? "exit " + result.status;
    throw new Error("PostgreSQL test process " + exit + ": " + result.stderr);
  }
  return result.stdout;
}

const renewPostgresFixture = String.raw`
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { getPostgresClient } from "@sps/shared-backend-database-config";
import { ConsistencyStore } from "@sps/providers-db/consistency";
import { CONSISTENCY_LEASE_MS } from "@sps/shared-utils";

const actor = "lease owner";

async function withRenewFixture(scenario) {
  const pg = getPostgresClient();
  const schema = "consistency_renew_" + randomUUID().replaceAll("-", "");
  const wrap = (connection, { beforeTransaction, beforeCommit, afterRollback } = {}) => {
    const redirect = (statement) => statement.replaceAll("sps_consistency.", schema + ".");
    const sql = (strings, ...values) => {
      const translated = strings.map(redirect);
      translated.raw = translated;
      return connection(translated, ...values);
    };
    sql.unsafe = (statement, values) => connection.unsafe(redirect(statement), values);
    sql.begin = async (mode, callback) => {
      const run = async (tx) => {
        const transaction = wrap(tx);
        await transaction.unsafe("SET LOCAL lock_timeout = '8s'; SET LOCAL statement_timeout = '10s'");
        await beforeTransaction?.(transaction);
        const result = await (callback ?? mode)(transaction);
        await beforeCommit?.(transaction);
        return result;
      };
      try {
        if (callback) {
          return await connection.begin(mode, run);
        }
        return await connection.begin(run);
      } catch (error) {
        await afterRollback?.(error);
        throw error;
      }
    };
    return sql;
  };

  const sql = wrap(pg);
  function createStore(hooks) {
    const store = new ConsistencyStore();
    Object.defineProperty(store, "sql", { value: wrap(pg, hooks) });
    return store;
  }

  async function insertQuery({ ref, auth = actor, dependencies = {}, expiresIn = "1 minute" }) {
    await sql.unsafe(
      "INSERT INTO sps_consistency.query(ref, identity, auth, dependencies, expires_at, retain_until) " +
      "VALUES ($1, $1, $2, $3::text::jsonb, clock_timestamp() + $4::interval, clock_timestamp() + interval '2 minutes')",
      [ref, auth, JSON.stringify(dependencies), expiresIn],
    );
  }

  async function readLeases(connection = sql) {
    const rows = await connection.unsafe("SELECT ref, expires_at, retain_until FROM sps_consistency.query");
    return Object.fromEntries(rows.map(({ ref, expires_at, retain_until }) => [ref, {
      expiresAt: expires_at.toISOString(),
      retainUntil: retain_until.toISOString(),
    }]));
  }

  try {
    await pg.unsafe('CREATE SCHEMA "' + schema + '"');
    await pg.unsafe('CREATE TABLE "' + schema + '".query (LIKE sps_consistency.query INCLUDING ALL)');
    await pg.unsafe('CREATE TABLE "' + schema + '".generation (LIKE sps_consistency.generation INCLUDING ALL)');
    await scenario({ sql, createStore, insertQuery, readLeases });
  } finally {
    try {
      await pg.unsafe('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE');
      const [row] = await pg.unsafe("SELECT to_regnamespace($1) IS NULL AS removed", [schema]);
      assert.equal(row.removed, true);
    } finally {
      await pg.end({ timeout: 1 });
    }
  }
}

function assertLeaseDeadline(expiresAt, startedAt) {
  const deadline = Date.parse(expiresAt);
  assert.equal(new Date(deadline).toISOString(), expiresAt);
  assert(deadline >= startedAt + CONSISTENCY_LEASE_MS);
  assert(deadline <= Date.now() + CONSISTENCY_LEASE_MS);
}

function assertStoredLeases(before, after, { renewedRefs, expiresAt }) {
  const expected = { ...before };
  const minimumRetention = new Date(Date.parse(expiresAt) + 2 * 60 * 1000).toISOString();
  for (const ref of renewedRefs) {
    expected[ref] = {
      expiresAt,
      retainUntil: minimumRetention > before[ref].retainUntil ? minimumRetention : before[ref].retainUntil,
    };
  }
  assert.deepEqual(after, expected);
}

async function waitFor(observe, description) {
  const deadline = performance.now() + 5000;
  while (performance.now() < deadline) {
    if (await observe()) {
      return;
    }
    await delay(20);
  }
  assert.fail(description);
}

function waitForSignal(promises, description) {
  return Promise.race([
    ...promises,
    delay(5000, undefined, { ref: false }).then(() => assert.fail(description)),
  ]);
}
`;

it("registers query metadata, renews eligible leases in request order and repairs legacy registrations", () => {
  runPostgres(
    renewPostgresFixture +
      String.raw`
await withRenewFixture(async ({ sql, createStore, insertQuery, readLeases }) => {
  const store = createStore();
  const status = { epoch: "fixture", cursor: "0" };
  const metadata = {
    dependencies: { current: "2", absent: "0" },
    collections: { collection: "4" },
    tags: ["fixture-tag"],
  };
  const legacyProps = { ...metadata, auth: actor, status, identity: "legacy" };
  async function readMetadata(ref) {
    const [{ fingerprint, dependencies, collections, tags }] = await sql.unsafe(
      "SELECT fingerprint, dependencies, collections, tags FROM sps_consistency.query WHERE ref = $1", [ref],
    );
    return { fingerprint, metadata: { dependencies, collections, tags } };
  }

  await sql.unsafe("INSERT INTO sps_consistency.generation(key, version) VALUES ('current', 2)");
  const { ref: matched } = await store.register({ ...legacyProps, identity: "matched" });
  const { ref: empty } = await store.register({ auth: actor, status, identity: "empty", dependencies: {} });
  assert.deepEqual((await readMetadata(matched)).metadata, metadata);
  assert.deepEqual((await readMetadata(empty)).metadata, { dependencies: {}, collections: {}, tags: [] });
  await sql.unsafe("UPDATE sps_consistency.query SET retain_until = expires_at + interval '30 seconds' WHERE ref = $1", [matched]);

  const { ref: legacy } = await store.register(legacyProps);
  const [{ fingerprint }] = await sql.unsafe(
    "UPDATE sps_consistency.query SET dependencies = to_jsonb(dependencies::text), " +
    "collections = to_jsonb(collections::text), tags = to_jsonb(tags::text) WHERE ref = $1 RETURNING fingerprint",
    [legacy],
  );
  assert(fingerprint);
  await insertQuery({ ref: "foreign", auth: "another owner" });
  await insertQuery({ ref: "expired", expiresIn: "-1 minute" });
  await insertQuery({ ref: "changed", dependencies: { absent: "0", current: "1" } });
  await insertQuery({ ref: "missing-version", dependencies: { absent: "1" } });

  const before = await readLeases();
  const refs = [empty, "foreign", matched, "missing", legacy, "expired", "changed", "missing-version", matched, "foreign"];
  const staleRefs = ["foreign", "missing", legacy, "expired", "changed", "missing-version", "foreign"];
  assert.deepEqual(await store.changed(refs, actor), staleRefs);

  const startedAt = Date.now();
  const result = await store.renew(refs, actor);
  assert.deepEqual(result.refs, staleRefs);
  assert.deepEqual(result.renewedRefs, [empty, matched, matched]);
  assertLeaseDeadline(result.expiresAt, startedAt);
  const after = await readLeases();
  assertStoredLeases(before, after, result);

  const staleStartedAt = Date.now();
  const staleOnly = await store.renew(staleRefs, actor);
  assert.deepEqual(staleOnly.refs, staleRefs);
  assert.deepEqual(staleOnly.renewedRefs, []);
  assertLeaseDeadline(staleOnly.expiresAt, staleStartedAt);
  assert.deepEqual(await readLeases(), after);

  const repaired = await store.register(legacyProps);
  assert.equal(repaired.ref, legacy);
  assert.deepEqual(await readMetadata(legacy), { fingerprint, metadata });
  assert.deepEqual(await store.changed([legacy], actor), []);
  const beforeRepairRenewal = await readLeases();
  const repairedRenewal = await store.renew([legacy], actor);
  assert.deepEqual(repairedRenewal.refs, []);
  assert.deepEqual(repairedRenewal.renewedRefs, [legacy]);
  assertStoredLeases(beforeRepairRenewal, await readLeases(), repairedRenewal);
});
`,
  );
}, 40000);

it("renews up to 100 input refs and answers empty or oversized requests without a database call", () => {
  runPostgres(
    renewPostgresFixture +
      String.raw`
await withRenewFixture(async ({ createStore, insertQuery, readLeases }) => {
  const disconnectedStore = new ConsistencyStore();
  Object.defineProperty(disconnectedStore, "sql", {
    get: () => assert.fail("An empty or oversized renewal accessed PostgreSQL"),
  });
  const startedAt = Date.now();
  const empty = await disconnectedStore.renew([], actor);
  assert.deepEqual(empty.refs, []);
  assert.deepEqual(empty.renewedRefs, []);
  assertLeaseDeadline(empty.expiresAt, startedAt);
  await assert.rejects(disconnectedStore.renew(Array(101).fill("live"), actor), /Too many consistency subscriptions/);

  const store = createStore();
  await insertQuery({ ref: "live" });
  const before = await readLeases();
  const refs = Array(100).fill("live");
  const result = await store.renew(refs, actor);
  assert.deepEqual(result.refs, []);
  assert.deepEqual(result.renewedRefs, refs);
  assertStoredLeases(before, await readLeases(), result);
});
`,
  );
}, 40000);

it.each(["expires", "changes generation"])(
  "renews only the live, unchanged lease when its neighbor %s during a confirmed lock wait",
  (change) => {
    runPostgres(
      renewPostgresFixture +
        `\nconst change = ${JSON.stringify(change)};\n` +
        String.raw`
await withRenewFixture(async ({ sql, createStore, insertQuery, readLeases }) => {
  const expires = change === "expires";
  await sql.unsafe("INSERT INTO sps_consistency.generation(key, version) VALUES ('dependency', 1)");
  await insertQuery({ ref: "live" });
  await insertQuery({ ref: "held", dependencies: { dependency: "1" }, expiresIn: expires ? "3 seconds" : "1 minute" });
  const before = await readLeases();

  const locked = Promise.withResolvers();
  const release = Promise.withResolvers();
  const started = Promise.withResolvers();
  const store = createStore({
    beforeTransaction: async (tx) => {
      const [transaction] = await tx.unsafe("SELECT pg_backend_pid() AS pid, transaction_timestamp()::text AS started_at");
      started.resolve(transaction);
    },
  });
  const holder = sql.begin(async (tx) => {
    await tx.unsafe("SELECT ref FROM sps_consistency.query WHERE ref = 'held' FOR UPDATE");
    const [{ pid }] = await tx.unsafe("SELECT pg_backend_pid() AS pid");
    locked.resolve(pid);
    await release.promise;
  });
  let renewal;
  let releaseTime;
  try {
    const holderPid = await waitForSignal([locked.promise, holder], "Could not lock the fixture row");
    renewal = store.renew(["live", "held"], actor);
    const completed = renewal.then(() => {
      assert.fail("Renewal completed before opening a transaction");
    });
    const transaction = await waitForSignal([started.promise, completed], "Renewal did not open a transaction");
    await waitFor(async () => {
      const [row] = await sql.unsafe("SELECT $1::int = ANY(pg_blocking_pids($2::int)) AS blocked", [holderPid, transaction.pid]);
      return row.blocked;
    }, "Renewal did not wait for the fixture row lock");

    const [lease] = await sql.unsafe(
      "SELECT expires_at > $1::timestamptz AS live_at_start FROM sps_consistency.query WHERE ref = 'held'",
      [transaction.started_at],
    );
    assert.equal(lease.live_at_start, true);
    if (expires) {
      await waitFor(async () => {
        const [row] = await sql.unsafe("SELECT expires_at <= clock_timestamp() AS expired FROM sps_consistency.query WHERE ref = 'held'");
        return row.expired;
      }, "The held lease did not expire");
    } else {
      await sql.unsafe("UPDATE sps_consistency.generation SET version = 2 WHERE key = 'dependency'");
    }
  } finally {
    releaseTime = Date.now();
    release.resolve();
    await Promise.allSettled([holder, renewal]);
  }

  await holder;
  const result = await renewal;
  assert.deepEqual(result.refs, ["held"]);
  assert.deepEqual(result.renewedRefs, ["live"]);
  assertLeaseDeadline(result.expiresAt, releaseTime);
  assertStoredLeases(before, await readLeases(), result);
});
`,
    );
  },
  40000,
);

it.each([
  {
    outcome: "recovers on attempt two and rechecks expiry",
    code: "40P01",
    forcedFailures: 1,
    expectedAttempts: 2,
    expiresBetweenAttempts: true,
  },
  {
    outcome: "recovers on attempt three",
    code: "40P01",
    forcedFailures: 2,
    expectedAttempts: 3,
  },
  {
    outcome: "reports exhaustion after three rollbacks",
    code: "40P01",
    forcedFailures: 3,
    expectedAttempts: 3,
  },
  {
    outcome: "propagates another SQLSTATE after the first attempt",
    code: "23514",
    forcedFailures: 3,
    expectedAttempts: 1,
  },
])(
  "renew $outcome",
  (scenario) => {
    runPostgres(
      renewPostgresFixture +
        `\nconst scenario = ${JSON.stringify(scenario)};\n` +
        String.raw`
import { logger } from "@sps/backend-utils";

await withRenewFixture(async ({ sql, createStore, insertQuery, readLeases }) => {
  const { code, forcedFailures, expectedAttempts, expiresBetweenAttempts } = scenario;
  const refs = ["live", "neighbor"];
  await insertQuery({ ref: "live" });
  await insertQuery({ ref: "neighbor", expiresIn: expiresBetweenAttempts ? "3 seconds" : "1 minute" });
  const before = await readLeases();

  const transactionIds = new Set();
  const errors = [];
  const events = [];
  let attempts = 0;
  let attemptStartedAt;
  const store = createStore({
    beforeTransaction: async (tx) => {
      attempts++;
      attemptStartedAt = Date.now();
      const [{ id }] = await tx.unsafe("SELECT pg_current_xact_id()::text AS id");
      transactionIds.add(id);
    },
    beforeCommit: async (tx) => {
      const provisional = await readLeases(tx);
      const renewedRefs = expiresBetweenAttempts && attempts > 1 ? ["live"] : refs;
      const expiresAt = provisional.live.expiresAt;
      assertLeaseDeadline(expiresAt, attemptStartedAt);
      assertStoredLeases(before, provisional, { renewedRefs, expiresAt });
      if (attempts <= forcedFailures) {
        await tx.unsafe("DO $$ BEGIN RAISE EXCEPTION 'fixture error mentioning 40P01' USING ERRCODE = '" + code + "'; END; $$");
      }
    },
    afterRollback: async (error) => {
      if (error.code !== code) {
        throw error;
      }
      assert.match(error.message, /fixture error mentioning 40P01/);
      errors.push(error);
      assert.deepEqual(await readLeases(), before);
      assert.deepEqual(events, []);
      if (expiresBetweenAttempts) {
        await waitFor(async () => {
          const [row] = await sql.unsafe("SELECT expires_at <= clock_timestamp() AS expired FROM sps_consistency.query WHERE ref = 'neighbor'");
          return row.expired;
        }, "The neighbor lease did not expire after rollback");
      }
    },
  });

  const errorEvent = logger.errorEvent;
  logger.errorEvent = (record) => events.push(record);
  try {
    const renewal = store.renew(refs, actor);
    if (forcedFailures >= expectedAttempts) {
      await assert.rejects(renewal, (error) => error === errors.at(-1));
      assert.deepEqual(await readLeases(), before);
    } else {
      const result = await renewal;
      assert.deepEqual(result.refs, expiresBetweenAttempts ? ["neighbor"] : []);
      assert.deepEqual(result.renewedRefs, expiresBetweenAttempts ? ["live"] : refs);
      assertLeaseDeadline(result.expiresAt, attemptStartedAt);
      assertStoredLeases(before, await readLeases(), result);
    }
    assert.equal(attempts, expectedAttempts);
    assert.equal(transactionIds.size, expectedAttempts);
    assert.equal(errors.length, Math.min(forcedFailures, expectedAttempts));
    if (code === "40P01" && forcedFailures === 3) {
      assert.equal(events.length, 1);
      const { occurredAt } = events[0];
      assert.equal(new Date(occurredAt).toISOString(), occurredAt);
      assert(Date.parse(occurredAt) >= attemptStartedAt);
      assert.deepEqual(events[0], { event: "consistency.renew.exhausted", occurredAt, code, attempts: 3 });
    } else {
      assert.deepEqual(events, []);
    }
  } finally {
    logger.errorEvent = errorEvent;
  }
});
`,
    );
  },
  40000,
);

it("renews overlapping lease batches without deadlocks while independent leases renew", () => {
  const report = runPostgres(
    renewPostgresFixture +
      String.raw`
await withRenewFixture(async ({ sql, createStore, insertQuery, readLeases }) => {
  for (const ref of ["c", "b1", "a", "b2", "d", "e"]) {
    await insertQuery({ ref });
  }
  const before = await readLeases();
  const firstRefs = ["a", "b1", "c"];
  const secondRefs = ["c", "b2", "a"];
  let deadlocks = 0;
  const afterRollback = (error) => {
    if (error.code === "40P01") {
      deadlocks++;
    }
  };

  async function renew(store, refs) {
    const startedAt = Date.now();
    const result = await store.renew(refs, actor);
    assertLeaseDeadline(result.expiresAt, startedAt);
    assert.deepEqual(result.refs, []);
    assert.deepEqual(result.renewedRefs, refs);
    return result;
  }

  // Reproduce the two competing access patterns from #375. PostgreSQL may
  // choose different plans on each installation. Observe the actual waits.
  function createWorker(refs, settings) {
    const started = Promise.withResolvers();
    let firstTransaction = true;
    const store = createStore({
      beforeTransaction: async (tx) => {
        await tx.unsafe("SET LOCAL plan_cache_mode = force_custom_plan; " + settings);
        if (firstTransaction) {
          firstTransaction = false;
          const [{ pid }] = await tx.unsafe("SELECT pg_backend_pid() AS pid");
          started.resolve(pid);
        }
      },
      afterRollback,
    });
    return { renew: () => renew(store, refs), started: started.promise };
  }

  const sequential = createWorker(firstRefs,
    "SET LOCAL enable_seqscan = on; SET LOCAL enable_indexscan = off; " +
    "SET LOCAL enable_bitmapscan = off; SET LOCAL enable_indexonlyscan = off",
  );
  const indexed = createWorker(secondRefs,
    "SET LOCAL enable_indexscan = on; SET LOCAL enable_seqscan = off; " +
    "SET LOCAL enable_bitmapscan = off; SET LOCAL enable_indexonlyscan = off",
  );

  async function blockers(pid) {
    const [row] = await sql.unsafe("SELECT pg_blocking_pids($1::int) AS pids", [pid]);
    return row.pids;
  }

  async function verifyPair(first, second, independentDeadline) {
    try {
      const [left, right] = await Promise.all([first, second]);
      const leases = await readLeases();
      assert.equal(leases.b1.expiresAt, left.expiresAt, "The first client's deadline must be saved for b1");
      assert.equal(leases.b2.expiresAt, right.expiresAt, "The second client's deadline must be saved for b2");
      assert([left.expiresAt, right.expiresAt].includes(leases.a.expiresAt));
      assert.equal(leases.c.expiresAt, leases.a.expiresAt, "Both shared leases must reflect one committed batch");
      for (const ref of ["d", "e"]) {
        assert.equal(leases[ref].expiresAt, independentDeadline, "A competing renewal changed " + ref);
      }
    } finally {
      await Promise.allSettled([first, second]);
    }
  }

  const locked = Promise.withResolvers();
  const release = Promise.withResolvers();
  const holder = sql.begin(async (tx) => {
    await tx.unsafe("SELECT ref FROM sps_consistency.query WHERE ref IN ('b1', 'b2') FOR UPDATE");
    const [{ pid }] = await tx.unsafe("SELECT pg_backend_pid() AS pid");
    locked.resolve(pid);
    await release.promise;
  });
  let first;
  let second;
  let independent;
  let independentDeadline;
  try {
    const holderPid = await waitForSignal([locked.promise, holder], "Could not lock both fixture rows");
    first = sequential.renew();
    const firstPid = await waitForSignal([
      sequential.started,
      first.then(() => assert.fail("The first renewal finished without opening a transaction")),
    ], "The first renewal did not start");
    await waitFor(async () => (await blockers(firstPid)).includes(holderPid),
      "The first renewal did not wait for the fixture holder");

    second = indexed.renew();
    const secondPid = await waitForSignal([
      indexed.started,
      second.then(() => assert.fail("The second renewal finished without opening a transaction")),
    ], "The second renewal did not start");
    const secondWaitsForFirst = async () => {
      const pids = await blockers(secondPid);
      return pids.includes(firstPid) && !pids.includes(holderPid);
    };
    await waitFor(secondWaitsForFirst, "The second renewal did not queue behind the first renewal");

    const independentStore = createStore({ afterRollback });
    independent = renew(independentStore, ["e", "d"]);
    const result = await waitForSignal([independent], "Independent leases could not renew during the lock wait");
    independentDeadline = result.expiresAt;
    assertStoredLeases(before, await readLeases(), result);
    assert((await blockers(firstPid)).includes(holderPid));
    assert(await secondWaitsForFirst());
  } finally {
    release.resolve();
    await Promise.allSettled([holder, first, second, independent]);
  }
  await holder;
  await verifyPair(first, second, independentDeadline);

  for (let pair = 0; pair < 50; pair++) {
    await verifyPair(sequential.renew(), indexed.renew(), independentDeadline);
  }
  console.log(JSON.stringify({ deadlocks }));
});
`,
  );
  expect(JSON.parse(report)).toEqual({ deadlocks: 0 });
}, 40000);
