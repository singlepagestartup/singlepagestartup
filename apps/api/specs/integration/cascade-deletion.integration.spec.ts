/**
 * BDD Suite: opt-in removal of an owned tree.
 * Given an editor with nested entries of the same model and shared references,
 * when the editor deletes a branch and restores it from the trash,
 * then it archives each reachable record once, leaving parents and earlier deletions untouched.
 */
import { randomUUID } from "node:crypto";
import { cascadeDeletions } from "@sps/providers-db/schema";
import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { pgTable, timestamp, uuid, text } from "drizzle-orm/pg-core";
import {
  createAppAssembly,
  CRUDService,
  DatabaseRepository,
  Configuration,
  withConsistencyTransaction,
  type IRepositoryConfiguration,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";

const fields = () => ({
  id: uuid("id").primaryKey(),
  updatedAt: timestamp("updated_at", { withTimezone: true, precision: 3 })
    .defaultNow()
    .notNull(),
  deletedAt: timestamp("deleted_at", { withTimezone: true, precision: 3 }),
});
const Entry = pgTable("test_cascade_entry", fields());
const Placement = pgTable("test_cascade_placement", {
  ...fields(),
  variant: text("variant").notNull().default("child"),
  parentId: uuid("parent_id")
    .notNull()
    .references(() => Entry.id),
  childId: uuid("child_id")
    .notNull()
    .references(() => Entry.id),
});
const PlacementNote = pgTable("test_cascade_note", {
  ...fields(),
  placementId: uuid("placement_id")
    .notNull()
    .references(() => Placement.id),
  noteId: uuid("note_id")
    .notNull()
    .references(() => Entry.id),
});
const schema = z
  .object({
    id: z.string(),
    deletedAt: z.date().nullable(),
    updatedAt: z.date(),
  })
  .passthrough();
type Row = z.infer<typeof schema>;

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
});

function fixture() {
  const assembly = createAppAssembly();
  function service(
    table: typeof Entry | typeof Placement | typeof PlacementNote,
    cascade?: IRepositoryConfiguration["cascade"],
  ) {
    const type = table === Entry ? "model" : "relation";
    const config = new Configuration({
      repository: {
        type: "database",
        Table: table,
        insertSchema: schema,
        selectSchema: schema,
        dump: { active: false, type: "json", directory: "" },
        seed: { active: false, module: "test", name: type, type },
        cascade,
      },
    });
    return new CRUDService<Row>(
      new DatabaseRepository(config, assembly),
    ).withAppAssembly(assembly);
  }
  const entry = service(Entry);
  const links = service(Placement, {
    owner: "parentId",
    child: "childId",
  });
  const notes = service(PlacementNote, {
    owner: "placementId",
    child: "noteId",
  });
  return { entry, links, notes };
}

async function example(
  run: (
    services: ReturnType<typeof fixture>,
    db: ReturnType<typeof getDrizzle>,
  ) => Promise<void>,
) {
  const rollback = new Error("Roll back the editor's test tree");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const services = fixture();
      const db = (services.entry.repository as DatabaseRepository<typeof Entry>)
        .db;
      await db.execute(
        sql`CREATE TEMP TABLE test_cascade_entry (id uuid primary key, updated_at timestamptz(3) default now(), deleted_at timestamptz(3)) ON COMMIT DROP`,
      );
      await db.execute(
        sql`CREATE TEMP TABLE test_cascade_placement (id uuid primary key, parent_id uuid references test_cascade_entry, child_id uuid references test_cascade_entry, variant text default 'child', updated_at timestamptz(3) default now(), deleted_at timestamptz(3)) ON COMMIT DROP`,
      );
      await db.execute(
        sql`CREATE TEMP TABLE test_cascade_note (id uuid primary key, placement_id uuid references test_cascade_placement, note_id uuid references test_cascade_entry, updated_at timestamptz(3) default now(), deleted_at timestamptz(3)) ON COMMIT DROP`,
      );
      await run(services, db);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
}

it("follows every variant on the right, leaving parents and prior deletions untouched on restore", async () => {
  await example(async ({ entry, links }, db) => {
    const [above, root, child, leaf, shared, old, alternate] = Array.from(
      { length: 7 },
      () => randomUUID(),
    );
    await db.insert(Entry).values(
      [above, root, child, leaf, shared, old, alternate].map((id) => ({
        id,
      })),
    );
    const [parent, first, second, sharedLink, other, , alternateLink] = await db
      .insert(Placement)
      .values(
        [
          { parentId: above, childId: root },
          { parentId: root, childId: child },
          { parentId: child, childId: leaf },
          { parentId: child, childId: shared },
          { parentId: above, childId: shared },
          { parentId: child, childId: old },
          { parentId: root, childId: alternate, variant: "other" },
        ].map((row) => ({ ...row, id: randomUUID() })),
      )
      .returning();
    await links.delete({ id: other.id });
    await entry.delete({ id: old });
    const archived = await entry.delete({ id: root, cascade: true });
    const hidden = async () =>
      (await db.select().from(Entry))
        .filter((r) => r.deletedAt)
        .map((r) => r.id)
        .sort();
    const hiddenLinks = async () =>
      (await db.select().from(Placement))
        .filter((r) => r.deletedAt)
        .map((r) => r.id)
        .sort();
    expect(await hidden()).toEqual(
      [root, child, leaf, shared, alternate, old].sort(),
    );
    expect(await hiddenLinks()).toEqual(
      [first.id, second.id, sharedLink.id, other.id, alternateLink.id].sort(),
    );
    await entry.restore({
      id: root,
      deletedAt: archived.deletedAt!.toISOString(),
    });
    expect(await hidden()).toEqual([old]);
    expect(await hiddenLinks()).toEqual([other.id]);
    expect(
      (await db.select().from(Placement).where(eq(Placement.parentId, above)))
        .map((r) => r.id)
        .sort(),
    ).toEqual([parent.id, other.id].sort());
  });
});

it("rejects a cycle without removing a link or either endpoint", async () => {
  await example(async ({ entry }, db) => {
    const [a, b] = [randomUUID(), randomUUID()];
    await db.insert(Entry).values([{ id: a }, { id: b }]);
    await db.insert(Placement).values([
      { id: randomUUID(), parentId: a, childId: b },
      { id: randomUUID(), parentId: b, childId: a },
    ]);
    await expect(entry.delete({ id: a, cascade: true })).rejects.toThrow(
      "Conflict",
    );
    expect((await db.select().from(Entry)).every((row) => !row.deletedAt)).toBe(
      true,
    );
    expect(
      (await db.select().from(Placement)).every((row) => !row.deletedAt),
    ).toBe(true);
  });
});

it("rolls back the entire branch if the owner refuses deletion", async () => {
  await example(async ({ entry }, db) => {
    const [a, b] = [randomUUID(), randomUUID()];
    await db.insert(Entry).values([{ id: a }, { id: b }]);
    await db
      .insert(Placement)
      .values({ id: randomUUID(), parentId: a, childId: b });
    await db.execute(
      sql`alter table test_cascade_entry add constraint locked_owner check (id <> ${a} or deleted_at is null)`.inlineParams(),
    );
    await expect(entry.delete({ id: a, cascade: true })).rejects.toThrow();
    expect((await db.select().from(Entry)).every((row) => !row.deletedAt)).toBe(
      true,
    );
    expect(
      (await db.select().from(Placement)).every((row) => !row.deletedAt),
    ).toBe(true);
  });
});

it("refuses to restore an unrelated deletion imported under the same operation", async () => {
  await example(async ({ entry }, db) => {
    const [a, b, c] = [randomUUID(), randomUUID(), randomUUID()];
    await db.insert(Entry).values([{ id: a }, { id: b }, { id: c }]);
    await db
      .insert(Placement)
      .values({ id: randomUUID(), parentId: a, childId: b });
    const archived = await entry.delete({ id: a, cascade: true });
    const other = await entry.delete({ id: c });
    const [root] = await db
      .select()
      .from(cascadeDeletions)
      .where(eq(cascadeDeletions.localId, a));
    await db.insert(cascadeDeletions).values({
      ...root,
      localId: c,
      position: 3,
      deletedAt: other.deletedAt!,
    });
    await expect(
      entry.restore({ id: a, deletedAt: archived.deletedAt!.toISOString() }),
    ).rejects.toThrow("does not belong");
    expect((await db.select().from(Entry)).every((row) => row.deletedAt)).toBe(
      true,
    );
  });
});

it("follows a relation that owns another placement without walking up to its endpoints", async () => {
  await example(async ({ links }, db) => {
    const [a, b, note, placement] = [
      randomUUID(),
      randomUUID(),
      randomUUID(),
      randomUUID(),
    ];
    await db.insert(Entry).values([{ id: a }, { id: b }, { id: note }]);
    await db
      .insert(Placement)
      .values({ id: placement, parentId: a, childId: b });
    await db
      .insert(PlacementNote)
      .values({ id: randomUUID(), placementId: placement, noteId: note });
    const archived = await links.delete({ id: placement, cascade: true });
    const hidden = async () =>
      (await db.select().from(Entry))
        .filter((row) => row.deletedAt)
        .map((row) => row.id);
    expect(await hidden()).toEqual([note]);
    expect((await db.select().from(PlacementNote))[0].deletedAt).toBeInstanceOf(
      Date,
    );
    await links.restore({
      id: placement,
      deletedAt: archived.deletedAt!.toISOString(),
    });
    expect(await hidden()).toEqual([]);
    expect((await db.select().from(PlacementNote))[0].deletedAt).toBeNull();
  });
});

it("archives a shared child once and keeps the outside link unchanged for restoration", async () => {
  await example(async ({ entry }, db) => {
    const [root, group, nested, other, shared] = Array.from({ length: 5 }, () =>
      randomUUID(),
    );
    await db
      .insert(Entry)
      .values([root, group, nested, other, shared].map((id) => ({ id })));
    const links = [
      [root, nested],
      [root, group],
      [group, nested],
      [root, shared],
      [group, shared],
      [other, shared],
    ].map(([parentId, childId]) => ({ id: randomUUID(), parentId, childId }));
    await db.insert(Placement).values(links);
    const archived = await entry.delete({ id: root, cascade: true });
    const live = async () =>
      (await db.select().from(Entry))
        .filter((row) => !row.deletedAt)
        .map((row) => row.id)
        .sort();
    expect(await live()).toEqual([other]);
    expect(await entry.findById({ id: shared })).toBeFalsy();
    expect(
      await entry.findById({ id: shared, params: { deleted: "only" } }),
    ).toMatchObject({ id: shared });
    expect(
      (await db.select().from(Placement))
        .filter((row) => !row.deletedAt)
        .map((row) => row.id),
    ).toEqual([links[5].id]);
    await entry.restore({
      id: root,
      deletedAt: archived.deletedAt!.toISOString(),
    });
    expect(await live()).toEqual([root, group, nested, other, shared].sort());
    expect(
      (await db.select().from(Placement)).every((row) => !row.deletedAt),
    ).toBe(true);
  });
});
