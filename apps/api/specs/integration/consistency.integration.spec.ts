/**
 * BDD Suite: Consistency storage in PostgreSQL.
 * Given registered queries and database writes that can overlap.
 * When clients renew leases or replay changes.
 * Then responses reflect the committed leases and dependency versions.
 */
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

it("captures direct SQL and cascades atomically, and delivers both commit orders", () => {
  const script = String.raw`
import assert from "node:assert/strict";
import {randomUUID,createHash} from "node:crypto";
import {getPostgresClient} from "@sps/shared-backend-database-config";
import {ConsistencyStore} from "@sps/providers-db";
import {reconcileCapture} from "./libs/shared/backend/database/config/src/lib/migrate/capture";
import {scopeDependencyKey,consistencyContext,trackRepositoryRead} from "./libs/shared/backend/api/src/lib/repository/database/context";
import {pgTable,uuid,text} from "drizzle-orm/pg-core";
import {getDrizzle} from "@sps/shared-backend-database-config";
import {createConsistencyRuntime,consistencyAuth} from "./libs/shared/backend/api/src/lib/mutation-effects/consistency";
import {readFile,readdir} from "node:fs/promises";
const pg=getPostgresClient();const store=new ConsistencyStore();
const suffix=randomUUID().replaceAll("-","");const parent="consistency_parent_"+suffix,child="consistency_child_"+suffix;
const childResource="public."+child,parentResource="public."+parent;
const thread=randomUUID(),message=randomUUID();const key=scopeDependencyKey(childResource,"thread_id",thread);
const initial=await store.status();
try {
  await pg.unsafe('CREATE TABLE "'+parent+'"(id uuid PRIMARY KEY)');
  await pg.unsafe('CREATE TABLE "'+child+'"(id uuid PRIMARY KEY,thread_id uuid REFERENCES "'+parent+'"(id) ON DELETE CASCADE,body text)');
  await pg.unsafe('SELECT sps_consistency.install_capture($1,$2,$3::jsonb)',[parentResource,"fixture.parents",JSON.stringify({id:"id"})]);
  await pg.unsafe('SELECT sps_consistency.install_capture($1,$2,$3::jsonb)',[childResource,"fixture.messages",JSON.stringify({id:"id",threadId:"thread_id",body:"body"})]);
  const Table=pgTable(child,{id:uuid("id"),threadId:uuid("thread_id"),body:text("body")});
  const scope={dependencies:new Map(),resources:new Set(),complete:true,isCovered:()=>store.covered(childResource)};
  await consistencyContext.run(scope,()=>trackRepositoryRead(Table,getDrizzle({}),{and:[{column:"threadId",method:"eq",value:thread}]}));
  assert.equal(scope.dependencies.get(key),"0");
  const ref=await store.register({auth:consistencyAuth(""),identity:"empty thread",dependencies:Object.fromEntries(scope.dependencies)});
  const same=await store.register({auth:consistencyAuth(""),identity:"empty thread",dependencies:Object.fromEntries([...scope.dependencies].reverse())});
  assert.equal(same.ref,ref.ref,"unchanged concurrent reads reuse a private capability");
  const renewed=await store.renew([ref.ref],consistencyAuth(""));assert(renewed.renewedRefs.includes(ref.ref));
  await pg.unsafe('INSERT INTO "'+parent+'"(id) VALUES($1)',[thread]);
  await pg.unsafe('INSERT INTO "'+child+'"(id,thread_id,body) VALUES($1,$2,$3)',[message,thread,"initial"]);
  assert.deepEqual(await store.changed([ref.ref],consistencyAuth("")),[ref.ref]);
  const runtimeA=createConsistencyRuntime({store,verifyAuthorization:async()=>{}}),runtimeB=createConsistencyRuntime({store,verifyAuthorization:async()=>{}});
  const framesA=[],framesB=[];
  const socketA={send:message=>framesA.push(JSON.parse(message)),close:()=>{}},socketB={send:message=>framesB.push(JSON.parse(message)),close:()=>{}};
  const fresh=await store.register({auth:consistencyAuth(""),identity:"two sessions",dependencies:await store.versions([...scope.dependencies.keys()])});
  const subscription=JSON.stringify({type:"subscribe",refs:[fresh.ref],cursor:"0",epoch:initial.epoch});
  await runtimeA.receive(socketA,subscription);await runtimeB.receive(socketB,subscription);
  await pg.unsafe('UPDATE "'+child+'" SET body=$1 WHERE id=$2',["two sessions",message]);
  for(let attempt=0;attempt<80;attempt++){await runtimeA.tick();await runtimeB.tick();if(framesA.some(frame=>frame.refs?.includes(fresh.ref))&&framesB.some(frame=>frame.refs?.includes(fresh.ref)))break;await new Promise(resolve=>setTimeout(resolve,100));}
  assert(framesA.some(frame=>frame.refs?.includes(fresh.ref)));assert(framesB.some(frame=>frame.refs?.includes(fresh.ref)));
  // A reconnect with an old GET baseline must reconcile even after cursor advancement.
  const reconnected=[];await runtimeA.receive({send:message=>reconnected.push(JSON.parse(message)),close:()=>{}},JSON.stringify({type:"subscribe",refs:[fresh.ref],cursor:(await store.status()).cursor,epoch:initial.epoch}));
  assert(reconnected.some(frame=>frame.type==="resync"&&frame.refs.includes(fresh.ref)));
  assert.deepEqual(await store.changed([fresh.ref],"different subject"),[fresh.ref]);
  await pg.unsafe('DELETE FROM sps_consistency.query WHERE ref=$1',[fresh.ref]);
  const before=(await store.versions([key]))[key];
  await assert.rejects(pg.begin(async tx=>{await tx.unsafe('UPDATE "'+child+'" SET body=$1 WHERE id=$2',["rollback",message]);throw new Error("rollback");}));
  assert.equal((await store.versions([key]))[key],before);
  let release;const gate=new Promise(done=>release=done);let started;const ready=new Promise(done=>started=done);
  const lateId=randomUUID();let earlyId=randomUUID();
  while(createHash("sha256").update(earlyId).digest()[0]%16===createHash("sha256").update(lateId).digest()[0]%16)earlyId=randomUUID();
  const late=pg.begin(async tx=>{await tx.unsafe('INSERT INTO "'+child+'"(id,thread_id,body) VALUES($1,$2,$3)',[lateId,thread,"late"]);started();await gate;});
  await ready;
  // A different scope/shard must be able to commit while T1 is open.
  const earlyThread=randomUUID();await pg.unsafe('INSERT INTO "'+parent+'"(id) VALUES($1)',[earlyThread]);
  await pg.unsafe('INSERT INTO "'+child+'"(id,thread_id,body) VALUES($1,$2,$3)',[earlyId,earlyThread,"early"]);
  await store.dispatch();release();await late;await store.dispatch();
  const otherKey=scopeDependencyKey(childResource,"thread_id",earlyThread);
  let cursor=initial.cursor;
  const events=[];
  for(let attempt=0;attempt<80;attempt++){
   await store.dispatch();
   const page=await store.events(cursor);
   if(page.length){
    events.push(...page);
    cursor=page.at(-1).sequence;
   }
   if(events.some(event=>event.keys.includes(key))&&events.some(event=>event.keys.includes(otherKey)))break;
   await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert(events.some(event=>event.keys.includes(key)));assert(events.some(event=>event.keys.includes(otherKey)));
  const previous=(await store.versions([key]))[key];
  await pg.unsafe('DELETE FROM "'+parent+'" WHERE id=$1',[thread]);
  assert(BigInt((await store.versions([key]))[key])>BigInt(previous));
  await store.dispatch();
  const descriptor = {resource: childResource, topic: "fixture.messages", columns: {id: "id", threadId: "thread_id", body: "body"}};
  await reconcileCapture(pg, descriptor, "initial");
  const resetKey = childResource + "|reset";
  const baseline = (await store.versions([resetKey]))[resetKey];
  const triggerOids = () => pg.unsafe(
    "SELECT oid FROM pg_trigger WHERE tgrelid=to_regclass($1) AND NOT tgisinternal ORDER BY oid",
    [childResource],
  );
  const beforeTriggers = await triggerOids();
  await reconcileCapture(pg, descriptor, "initial");
  assert.equal((await store.versions([resetKey]))[resetKey], baseline);
  assert.deepEqual(Array.from(await triggerOids()), Array.from(beforeTriggers));
  await pg.unsafe('ALTER TABLE "' + child + '" ADD COLUMN client_reference uuid');
  descriptor.columns.clientReference = "client_reference";
  await assert.rejects(store.assertCoverage([descriptor]), /Consistency migrations required/);
  await reconcileCapture(pg, descriptor, "new-field");
  await store.assertCoverage([descriptor]);
  assert.equal(BigInt((await store.versions([resetKey]))[resetKey]), BigInt(baseline) + 1n);
  await pg.unsafe('INSERT INTO "' + child + '"(id,client_reference) VALUES ($1,$2)', [randomUUID(),message]);
  const fieldKey = scopeDependencyKey(childResource, "client_reference", message);
  assert.equal((await store.versions([fieldKey]))[fieldKey], "1");
  // Exercise maintenance on isolated copies of the generated infrastructure.
  // The live application's epoch and registry are never reset by this test.
  const namespace="consistency_reset_"+suffix;
  try {
    const folder="libs/providers/db/src/lib/drizzle/migrations";
    for(const migration of (await readdir(folder)).filter(name=>name.endsWith('.sql')&&!name.includes('consistency-capture')).sort()) {
      const migrationSql=(await readFile(folder+'/'+migration,'utf8')).replaceAll('"sps_consistency"','"'+namespace+'"').replaceAll('sps_consistency.',namespace+'.');
      for(const statement of migrationSql.split('--> statement-breakpoint'))if(statement.trim())await pg.unsafe(statement);
    }
    class FixtureStore extends ConsistencyStore {
      assertCoverage() {
        return super.assertCoverage([]);
      }
    }
    const isolated = new FixtureStore();
    const wrap=connection=>{
      const tagged=(strings,...values)=>{const translated=strings.map(value=>value.replace(/sps_consistency\.(?!capture\()/g,namespace+'.'));translated.raw=translated;return connection(translated,...values);};
      tagged.begin=callback=>connection.begin(tx=>callback(wrap(tx)));return tagged;
    };
    Object.defineProperty(isolated,'sql',{value:wrap(pg)});
    await pg.unsafe('INSERT INTO "'+namespace+'".state(id,value) VALUES($1,$2)',['epoch','before']);
    await pg.unsafe('INSERT INTO "'+namespace+'".resource(resource,topic,columns) VALUES($1,$2,$3::jsonb)',[childResource,'fixture.messages','{}']);
    // A child project may retain a registration from before a model was renamed.
    const retiredResource = namespace + '.retired';
    await pg.unsafe(
      'INSERT INTO "' + namespace + '".resource(resource,topic,columns) VALUES($1,$2,$3::jsonb)',
      [retiredResource, 'fixture.retired', '{}'],
    );
    await isolated.assertCoverage();
    await pg.unsafe('CREATE TABLE "' + namespace + '".retired(id uuid primary key)');
    await assert.rejects(
      isolated.assertCoverage(),
      error => error.message.includes(retiredResource),
    );
    await pg.unsafe('DROP TABLE "' + namespace + '".retired');
    await isolated.register({auth:'actor',identity:'maintenance',dependencies:{[childResource+'|reset']:'0'},tags:['fixture-tag']});
    await assert.rejects(isolated.reset(async()=>{throw new Error('Next unavailable');}));
    assert.equal((await isolated.status()).epoch,'before');
    const epoch=await isolated.reset(async tags=>assert(tags.includes('fixture-tag')));
    assert.equal((await isolated.status()).epoch,epoch);
    assert.equal((await isolated.versions([childResource+'|reset']))[childResource+'|reset'],'1');
    assert.equal((await isolated.diagnostics()).pending,1);
    assert.equal((await isolated.diagnostics()).retained_refs,0);
  }finally{await pg.unsafe('DROP SCHEMA IF EXISTS "'+namespace+'" CASCADE');}
  console.log(JSON.stringify({captured:true,rollback:true,emptyMembership:true,cascade:true,lateCommit:true}));
} finally {
  await pg.unsafe('DROP TABLE IF EXISTS "'+child+'"');await pg.unsafe('DROP TABLE IF EXISTS "'+parent+'"');
  await pg.unsafe('DELETE FROM sps_consistency.state WHERE id=$1', ['migration:' + childResource]);
  await pg.unsafe('DELETE FROM sps_consistency.query WHERE identity=$1',["empty thread"]);
  await pg.unsafe('DELETE FROM sps_consistency.resource WHERE resource=$1 OR resource=$2',[parentResource,childResource]);
  await pg.end();
}
`;
  expect(runPostgres(script)).toContain('"lateCommit":true');
}, 40000);

it("tracks exact permission paths across insert, rename and delete", () => {
  const result = runPostgres(String.raw`
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDrizzle, getPostgresClient } from "@sps/shared-backend-database-config";
import { ConsistencyStore } from "@sps/providers-db/consistency";
import { Table } from "@sps/rbac/models/permission/backend/repository/database";
import { consistencyContext, trackRepositoryRead } from "./libs/shared/backend/api/src/lib/repository/database/context";

const db = getDrizzle({});
const store = new ConsistencyStore();
const rollback = new Error("rollback fixture");
const path = "/api/fixture/путь|" + randomUUID();
const nextPath = path + "/changed";
const grant = {type: "HTTP", method: "GET", path};
try {
  await assert.rejects(db.transaction(async (tx) => {
    const read = async (target) => {
      const state = {
        complete: true, dependencies: new Map(), resources: new Set(),
        isCovered: (resource) => store.covered(resource),
      };
      const and = Object.entries({...grant, path:target}).map(([column,value]) => ({
        column, value, method: "eq",
      }));
      await consistencyContext.run(state, () => trackRepositoryRead(Table, tx, {and}));
      assert.equal(state.complete, true);
      assert.equal(state.dependencies.size, 2);
      return state.dependencies;
    };
    const missing = await read(path);
    const [row] = await tx.insert(Table).values(grant).returning({id:Table.id});
    const present = await read(path);
    assert.notDeepEqual(present, missing);
    await tx.insert(Table).values({...grant, path:path+"/unrelated"});
    assert.deepEqual(await read(path), present);
    const beforeRename = await read(nextPath);
    await tx.update(Table).set({path:nextPath}).where(eq(Table.id, row.id));
    const moved = await read(nextPath);
    assert.notDeepEqual(await read(path), present);
    assert.notDeepEqual(moved, beforeRename);
    await tx.delete(Table).where(eq(Table.id, row.id));
    assert.notDeepEqual(await read(nextPath), moved);
    throw rollback;
  }), (error) => error === rollback);
  console.log("exact scopes verified");
} finally {
  await getPostgresClient().end();
}
`);
  expect(result).toContain("exact scopes verified");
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
  if (result.status !== 0)
    throw new Error(result.stderr || result.stdout || String(result.error));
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

it("renews overlapping lease batches in one lock order while independent leases renew", () => {
  runPostgres(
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

  function createWorker(refs, settings, scan) {
    const started = Promise.withResolvers();
    let planChecked = false;
    const store = createStore({
      beforeTransaction: async (tx) => {
        await tx.unsafe("SET LOCAL plan_cache_mode = force_custom_plan; " + settings);
        if (!planChecked) {
          const [row] = await tx.unsafe(
            "EXPLAIN (FORMAT JSON) SELECT ref FROM sps_consistency.query " +
            "WHERE ref = ANY($1::text[]) AND auth = $2 AND expires_at > now() ORDER BY ref FOR UPDATE",
            [refs, actor],
          );
          let node = row["QUERY PLAN"][0].Plan;
          while (node.Plans?.length === 1) {
            node = node.Plans[0];
          }
          assert.equal(node["Node Type"], scan);
          const [{ pid }] = await tx.unsafe("SELECT pg_backend_pid() AS pid");
          planChecked = true;
          started.resolve(pid);
        }
      },
      afterRollback,
    });
    return { renew: () => store.renew(refs, actor), started: started.promise };
  }

  const sequential = createWorker(firstRefs,
    "SET LOCAL enable_seqscan = on; SET LOCAL enable_indexscan = off; " +
    "SET LOCAL enable_bitmapscan = off; SET LOCAL enable_indexonlyscan = off",
    "Seq Scan",
  );
  const indexed = createWorker(secondRefs,
    "SET LOCAL enable_indexscan = on; SET LOCAL enable_seqscan = off; " +
    "SET LOCAL enable_bitmapscan = off; SET LOCAL enable_indexonlyscan = off",
    "Index Scan",
  );

  async function blockers(pid) {
    const [row] = await sql.unsafe("SELECT pg_blocking_pids($1::int) AS pids", [pid]);
    return row.pids;
  }

  async function assertPair(first, second) {
    try {
      const [left, right] = await Promise.all([first, second]);
      assert.deepEqual(left.refs, []);
      assert.deepEqual(right.refs, []);
      assert.deepEqual(left.renewedRefs, firstRefs);
      assert.deepEqual(right.renewedRefs, secondRefs);
      const leases = await readLeases();
      assert.equal(leases.b1.expiresAt, left.expiresAt);
      assert.equal(leases.b2.expiresAt, right.expiresAt);
      for (const ref of ["a", "c"]) {
        assert([left.expiresAt, right.expiresAt].includes(leases[ref].expiresAt));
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
  try {
    const holderPid = await waitForSignal([locked.promise, holder], "Could not lock both fixture rows");
    first = sequential.renew();
    const firstPid = await waitForSignal([
      sequential.started,
      first.then(() => assert.fail("The first renewal finished without opening a transaction")),
    ], "The sequential scan did not start");
    await waitFor(async () => (await blockers(firstPid)).includes(holderPid),
      "The first renewal did not wait for the fixture holder");

    second = indexed.renew();
    const secondPid = await waitForSignal([
      indexed.started,
      second.then(() => assert.fail("The second renewal finished without opening a transaction")),
    ], "The index scan did not start");
    const secondWaitsForFirst = async () => {
      const pids = await blockers(secondPid);
      return pids.includes(firstPid) && !pids.includes(holderPid);
    };
    await waitFor(secondWaitsForFirst, "The second renewal did not queue behind the first renewal");

    const independentStore = createStore({ afterRollback });
    independent = independentStore.renew(["e", "d"], actor);
    const result = await waitForSignal([independent], "Independent leases could not renew during the lock wait");
    assert.deepEqual(result.refs, []);
    assert.deepEqual(result.renewedRefs, ["e", "d"]);
    assertStoredLeases(before, await readLeases(), result);
    assert((await blockers(firstPid)).includes(holderPid));
    assert(await secondWaitsForFirst());
  } finally {
    release.resolve();
    await Promise.allSettled([holder, first, second, independent]);
  }
  await holder;
  await assertPair(first, second);

  for (let pair = 0; pair < 50; pair++) {
    await assertPair(sequential.renew(), indexed.renew());
  }
  assert.equal(deadlocks, 0, "A retry encountered a PostgreSQL deadlock");
});
`,
  );
}, 40000);
