/** Run the standard dump and seed against transaction-local tables in the connected schema. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { getTableName, sql } from "drizzle-orm";
import {
  consistencyContext,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
} from "@sps/shared-backend-database-config";
import {
  Table as Permission,
  dataDirectory,
  selectSchema,
} from "@sps/rbac/models/permission/backend/repository/database";
import { Table as Role } from "@sps/rbac/models/role/backend/repository/database";
import { Table as Grant } from "@sps/rbac/relations/roles-to-permissions/backend/repository/database";
import { dump } from "../../../src/db/dump";
import { applyRecords } from "../../../src/db/seed";

const [directory, legacyId, restrictedId, ...ids] = process.argv.slice(2);
assert.ok(directory && process.env.NODE_ENV === "test");
assert.ok(ids.length > 1 && ids.includes(restrictedId));
assert.equal(new Set(ids).size, ids.length);
const backup = join(directory, "before");
const upgrade = join(directory, "upgrade");
type Database = ReturnType<typeof getDrizzle>;
async function trial(database: Database, run: (tx: Database) => Promise<void>) {
  const rollback = new Error("Discard permission trial");
  try {
    await withConsistencyTransaction(database, async () => {
      await run(consistencyContext.getStore()!.database);
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }
}

async function save(folder: string, row: { id: string }) {
  const path = join(upgrade, folder);
  await mkdir(path, { recursive: true });
  await writeFile(join(path, row.id + ".json"), JSON.stringify(row));
}

async function snapshot(id: string) {
  const row = selectSchema.parse(
    JSON.parse(
      await readFile(join(dataDirectory, id + ".json"), "utf8"),
      (key, value) =>
        value && ["createdAt", "updatedAt", "deletedAt"].includes(key)
          ? new Date(value)
          : value,
    ),
  );
  assert.equal(row.id, id);
  // Local identifiers keep consistency records separate from the installed catalog.
  const copy = { ...row, id: randomUUID(), deletedAt: row.deletedAt ?? null };
  await save("rbac.model.permission", copy);
  return copy;
}

async function original(tx: Database) {
  return {
    permissions: await tx.select().from(Permission).orderBy(Permission.id),
    grants: await tx.select().from(Grant).orderBy(Grant.id),
    roles: await tx.select().from(Role).orderBy(Role.id),
  };
}

try {
  await trial(getDrizzle({}), async (tx) => {
    const tables = await tx.execute<{ table_name: string }>(
      sql`SELECT table_name FROM information_schema.columns WHERE table_schema='public' AND column_name='deleted_at'`,
    );
    for (const { table_name } of tables) {
      const name = sql.identifier(table_name);
      await tx.execute(
        sql`CREATE TEMP TABLE ${name} (LIKE public.${name} INCLUDING ALL) ON COMMIT DROP`,
      );
    }
    for (const table of [Permission, Role, Grant]) {
      const name = getTableName(table);
      const [mode] = await tx.execute(
        sql`select to_regclass(${name})<>to_regclass(${"public." + name}) as isolated`,
      );
      assert.equal(mode.isolated, true);
    }

    await dump(upgrade);
    const actions = await Promise.all(ids.map(snapshot));
    const legacy = await snapshot(legacyId);
    const restricted = actions[ids.indexOf(restrictedId)];
    const active = (row: typeof Permission.$inferSelect) => ({
      ...row,
      updatedAt: row.createdAt,
      deletedAt: null,
    });
    async function install(db: Database) {
      await applyRecords(upgrade);
      const rows = await db.select().from(Permission);
      assert.deepEqual(
        rows.filter((row) => row.deletedAt).map((row) => row.path),
        [legacy.path],
      );
      const routes = (items: typeof rows) =>
        items.map((row) => row.method + " " + row.path).sort();
      assert.deepEqual(
        routes(rows.filter((row) => !row.deletedAt)),
        routes(actions),
      );
      return rows.filter((row) => !row.deletedAt).length;
    }

    await trial(tx, async (db) => {
      await install(db);
      await install(db);
      assert.deepEqual(await db.select().from(Grant), []);
    });

    let before: Awaited<ReturnType<typeof original>>;
    let installed = 0;
    await trial(tx, async (db) => {
      const [staff, specialist] = await db
        .insert(Role)
        .values(
          ["Staff", "Specialist"].map((title) => ({
            slug: randomUUID(),
            title,
          })),
        )
        .returning();
      await db.insert(Permission).values([active(legacy), active(restricted)]);
      const [old] = await db
        .insert(Grant)
        .values([
          { permissionId: legacy.id, roleId: staff.id },
          { permissionId: restricted.id, roleId: specialist.id },
        ])
        .returning();
      before = await original(db);
      await dump(backup);
      // The project explicitly splits its old grant. Specialist already has a stricter assignment.
      const updatedAt = new Date(old.updatedAt.getTime() + 1000);
      const folder = "rbac.relation.roles-to-permissions";
      const archived = { ...old, updatedAt, deletedAt: updatedAt };
      await save(folder, archived);
      for (const action of actions) {
        if (action.id === restricted.id) continue;
        const link = { ...old, id: randomUUID(), permissionId: action.id };
        await save(folder, link);
      }
      await trial(db, async (upgraded) => {
        for (let pass = 0; pass < 2; pass++) {
          installed = await install(upgraded);
          const grants = await upgraded.select().from(Grant);
          assert.deepEqual(
            grants.filter((row) => row.deletedAt).map((row) => row.id),
            [old.id],
          );
          for (const action of actions) {
            assert.deepEqual(
              grants
                .filter(
                  (row) => !row.deletedAt && row.permissionId === action.id,
                )
                .map((row) => row.roleId),
              [action.id === restricted.id ? specialist.id : staff.id],
            );
          }
          assert.equal(grants.length, actions.length + 1);
        }
      });
      assert.deepEqual(await original(db), before);
    });

    assert.deepEqual(await original(tx), {
      permissions: [],
      grants: [],
      roles: [],
    });
    await applyRecords(backup);
    const restored = await original(tx);
    assert.deepEqual(restored, before!);
    console.log(
      JSON.stringify({ installed, restored: restored.grants.length }),
    );
  });
} finally {
  await getPostgresClient().end();
}
process.exit(0);
