/**
 * BDD Suite: Consistency checks for custom API reads
 * Given a developer adds queries to a module
 * When they run the audit command
 * Then the command reports the untracked sources, including reads in callbacks,
 * without asking for duplicate registration of dependencies already covered.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const cli = join(import.meta.dirname, "../dev/audit-consistency-reads.mjs");

function audit(source, helper) {
  const cwd = mkdtempSync(join(tmpdir(), "sps-consistency-"));
  try {
    const directory = join(cwd, "libs/modules/example/backend/app/api/src/lib");
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, "repository.ts"), source);
    if (helper) writeFileSync(join(directory, "helper.ts"), helper);
    return spawnSync(process.execPath, [cli], { cwd, encoding: "utf8" });
  } finally {
    rmSync(cwd, { force: true, recursive: true });
  }
}

test("shares registered sources with nested builders and ignores ordinary selection methods", () => {
  const result = audit(`
    class Repository extends DatabaseRepository<typeof Table> {
      async list() {
        await this.trackRead();
        await trackRepositoryRead(Owner, this.db);
        const author = alias(Owner, "author");
        const query = () => this.db.select().from(Table).innerJoin(author, match);
        return query();
      }
    }
    function choose(schedule, states) { return schedule.select(states); }
  `);
  assert.equal(result.stderr, "");
  assert.equal(result.status, 0);
  assert.match(result.stdout, /1 SQL read/);
});

test("identifies each missing source, even when other reads are tracked", () => {
  const result = audit(`
    async function list() {
      await trackRepositoryRead(Article, db);
      return db.select().from(Article).leftJoin(Placement, match);
    }
    async function nested() {
      await trackRepositoryRead(Article, db);
      return run(() => db.select().from(Message));
    }
    async function incomplete() {
      const ignored = async () => { await trackRepositoryRead(Order, db); };
      const rows = await db.select().from(Order);
      await trackRepositoryRead(Order, db);
      return rows;
    }
  `);
  assert.equal(result.status, 1);
  assert.equal(result.stderr.trim().split("\n").length, 3);
  for (const table of ["Placement", "Message", "Order"]) {
    assert.ok(result.stderr.includes(table), result.stderr);
  }
});

test("checks all uses of a shared predicate and keeps API reads in the inventory", () => {
  const result = audit(`
    function allowed() { return exists(db.select().from(Grant)); }
    async function first() {
      await Promise.all([Article, Grant].map(t => trackRepositoryRead(t, db)));
      return db.select().from(Article).where(allowed());
    }
    async function second() {
      await trackRepositoryRead(Article, db);
      return db.select().from(Article).where(allowed());
    }
    async function other() { return fetch(API_SERVICE_URL + "/unsafe"); }
  `);
  assert.equal(result.status, 1);
  assert.equal(result.stderr.trim().split("\n").length, 2);
  assert.match(result.stderr, /Grant/);
  assert.match(result.stderr, /responsePipe/);
});

test("does not credit unawaited, conditional or unrelated registrations", () => {
  const result = audit(`
    async function read(enabled) {
      if (enabled) await trackRepositoryRead(Item, db);
      await Promise.all([Category].map(t => { trackRepositoryRead(t, db); }));
      return db.select().from(Item).innerJoin(Category, match);
    }
    async function race() {
      return Promise.all([trackRepositoryRead(File, db), db.select().from(File)]);
    }
    function other(source: ReturnType<typeof getTable>) {
      return db.select().from(source);
    }
  `);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Item/);
  assert.match(result.stderr, /Category/);
  assert.match(result.stderr, /File/);
  assert.match(result.stderr, /source/);
});

test("keeps raw SQL joins visible alongside advisory locks and schema inspection", () => {
  const result = audit(`
    async function read() {
      await db.execute(sql\`select pg_try_advisory_xact_lock(1)\`);
      await db.execute(sql\`select oid from pg_class\`);
      await trackRepositoryRead(Orders, db);
      return db.execute(sql\`select * from \${Orders} join \${Products} on true\`);
    }
  `);
  assert.equal(result.status, 1);
  assert.equal(result.stderr.trim().split("\n").length, 1);
  assert.match(result.stderr, /Products/);
});

test("resolves aliases across files and checks the link source before following IDs", () => {
  const result = audit(
    `
    import { Table } from "articles";
    import { Table as Author } from "profiles";
    import { published } from "./helper";
    async function list() {
      await trackRepositoryRead(Table, db);
      await trackLinkedIds(db, Link, Link.profileId, filters, Author);
      return db.select().from(Table).innerJoin(Author, match).where(published());
    }
  `,
    `
    import { Table } from "publications";
    export function published() { return exists(db.select().from(Table)); }
  `,
  );
  assert.equal(result.status, 1);
  assert.equal(result.stderr.trim().split("\n").length, 2);
  assert.match(result.stderr, /helper\.ts:.*Table/);
  assert.match(result.stderr, /repository\.ts:.*Link/);
});
