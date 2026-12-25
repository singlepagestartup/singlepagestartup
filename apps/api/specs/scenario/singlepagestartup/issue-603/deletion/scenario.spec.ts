/**
 * BDD Scenario: a publisher removes a category on one installation.
 * Given two sessions with independent copies of the same Blog table,
 * when a publisher creates, edits, deletes and then restores a category,
 * then the next snapshot controls visibility on the recipient. Removing the
 * source permanently must leave the recipient's last state untouched.
 */
import {
  exportRecordSnapshot,
  importRecordSnapshot,
} from "@sps/shared-backend-api";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm, appendFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq, getTableName, sql, inArray } from "drizzle-orm";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { api as blogModuleCategoryApi } from "@sps/blog/models/category/sdk/server";
import { route, serverHost } from "@sps/blog/models/category/sdk/model";
import { Table as Article } from "@sps/blog/models/article/backend/repository/database";
import { Table as Placement } from "@sps/blog/relations/categories-to-articles/backend/repository/database";
import { Configuration as PlacementConfiguration } from "@sps/blog/relations/categories-to-articles/backend/app/api/src/lib/configuration";
import { Repository as PlacementRepository } from "@sps/blog/relations/categories-to-articles/backend/app/api/src/lib/repository";
import { Service as PlacementService } from "@sps/blog/relations/categories-to-articles/backend/app/api/src/lib/service";
import { Table } from "@sps/blog/models/category/backend/repository/database";
import { Configuration } from "@sps/blog/models/category/backend/app/api/src/lib/configuration";
import { Repository } from "@sps/blog/models/category/backend/app/api/src/lib/repository";
import { Service } from "@sps/blog/models/category/backend/app/api/src/lib/service";

type Transaction = Parameters<
  Parameters<ReturnType<typeof getDrizzle>["transaction"]>[0]
>[0];

// Both sessions use the configured development database. The temporary
// table shadows the real category table only on its own connection.
async function installation(tx: Transaction, directory: string) {
  const name = sql.identifier(getTableName(Table));
  await tx.execute(
    sql`CREATE TEMP TABLE ${name} (LIKE public.${name} INCLUDING ALL) ON COMMIT DROP`,
  );
  const config = new Configuration();
  config.repository.dump.directory = directory;
  // This scenario isolates transport from access grants. API tests exercise RBAC.
  delete config.repository.recordRoute;
  const repository = new Repository(config);
  repository.db = tx;
  return new Service(repository);
}

afterAll(async () => {
  await getPostgresClient().end();
  await resetPostgresClient();
});

it("propagates a deletion even when the recipient assigned a different ID", async () => {
  const db = getDrizzle({});
  const directory = await mkdtemp(join(tmpdir(), "sps-603-"));
  const rollback = new Error("Roll back only the two test sessions");
  try {
    await db
      .transaction(async (first) => {
        const source = await installation(first, directory);
        await db.transaction(async (second) => {
          const recipient = await installation(second, directory);
          const slug = "test-" + randomUUID();
          const local = await source.create({
            data: { slug, adminTitle: "Draft" },
          });
          const remote = await recipient.create({
            data: { slug, adminTitle: "Draft" },
          });
          const own = await recipient.create({
            data: { slug: "local-" + randomUUID() },
          });
          await second
            .update(Table)
            .set({ updatedAt: new Date(0) })
            .where(eq(Table.id, remote.id));
          const id = local.id;
          const remoteId = remote.id;
          expect(remoteId).not.toBe(id);
          const publish = async () => {
            const snapshot = join(directory, "snapshot");
            const { release } = await exportRecordSnapshot({
              directory: snapshot,
              source: slug,
              publishPublic: false,
              dump: async () => {
                await source.dump();
              },
            });
            await importRecordSnapshot({
              directory: snapshot,
              release,
              seed: async () => {
                await recipient.seed({ seeds: [] });
              },
            });
          };
          // A first import may pair active records by slug. It must not restore
          // an unrelated local tombstone just because the incoming row is newer.
          await second
            .update(Table)
            .set({ deletedAt: new Date(0) })
            .where(eq(Table.id, remoteId));
          await expect(publish()).rejects.toThrow(
            "Confirm a unique local identity",
          );
          expect(await recipient.findById({ id: remoteId })).toBeFalsy();
          await second
            .update(Table)
            .set({ deletedAt: null })
            .where(eq(Table.id, remoteId));
          await publish();
          const renamed = slug + "-new";
          await source.update({
            id,
            data: { adminTitle: "Published", slug: renamed },
          });
          await publish();
          expect(await recipient.findById({ id: remoteId })).toMatchObject({
            adminTitle: "Published",
            slug: renamed,
          });
          await first
            .update(Table)
            .set({ adminTitle: "Competing edit" })
            .where(eq(Table.id, id));
          await expect(publish()).rejects.toThrow("Divergent snapshot version");
          // The last write preceded a backwards clock adjustment on the source.
          await first
            .update(Table)
            .set({
              adminTitle: "Published",
              updatedAt: new Date(Date.now() + 60_000),
            })
            .where(eq(Table.id, id));
          await source.delete({ id });
          await publish();
          await publish();
          expect(await recipient.findById({ id: remoteId })).toBeFalsy();
          expect(await recipient.count()).toBe(1);
          expect(await recipient.find()).toMatchObject([{ id: own.id }]);
          const deleted = await first
            .select()
            .from(Table)
            .where(eq(Table.id, id));
          expect(deleted).toMatchObject([{ id, deletedAt: expect.any(Date) }]);
          const [copy] = await second
            .select()
            .from(Table)
            .where(eq(Table.id, remoteId));
          expect(copy.deletedAt).toEqual(deleted[0].deletedAt);
          await writeFile(join(directory, id + ".json"), JSON.stringify(local));
          await recipient.seed({ seeds: [] });
          expect(await recipient.findById({ id: remoteId })).toBeFalsy();
          expect(await second.select().from(Table)).toHaveLength(2);
          await source.restore({
            id,
            deletedAt: deleted[0].deletedAt!.toISOString(),
          });
          await publish();
          expect(await recipient.findById({ id: remoteId })).toMatchObject({
            id: remoteId,
            deletedAt: null,
          });
          // A normal edit and a conditional write must both advance the
          // restored revision, even while the clock is behind it.
          await source.update({ id, data: { adminTitle: "Revised" } });
          await publish();
          expect(await recipient.findById({ id: remoteId })).toMatchObject({
            adminTitle: "Revised",
          });
          await source.repository.consumeFirstByField(
            "id",
            id,
            { adminTitle: "Confirmed" },
            { and: [{ column: "adminTitle", method: "eq", value: "Revised" }] },
          );
          await source.delete({ id });
          await publish();
          expect(await recipient.findById({ id: remoteId })).toBeFalsy();
          const [again] = await recipient.find({ params: { deleted: "only" } });
          expect(again).toMatchObject({
            id: remoteId,
            adminTitle: "Confirmed",
          });
          await source.restore({
            id,
            deletedAt: again.deletedAt!.toISOString(),
          });
          await publish();

          // Permanent removal before publishing another deletion is local.
          await source.delete({ id });
          const [removed] = await first
            .select()
            .from(Table)
            .where(eq(Table.id, id));
          await source.destroy({
            id,
            deletedAt: removed.deletedAt!.toISOString(),
            confirm: true,
          });
          await publish();
          expect(await first.select().from(Table)).toHaveLength(0);
          expect(await recipient.findById({ id: remoteId })).toMatchObject({
            id: remoteId,
            deletedAt: null,
          });
          const seed = jest.fn();
          const snapshot = join(directory, "snapshot");
          await expect(
            importRecordSnapshot({
              directory: snapshot,
              release: randomUUID(),
              seed,
            }),
          ).rejects.toThrow("release mismatch");
          await appendFile(
            join(snapshot, "records", "blog.model.category.json"),
            " ",
          );
          await expect(
            importRecordSnapshot({ directory: snapshot, seed }),
          ).rejects.toThrow("corrupt snapshot");
          expect(seed).not.toHaveBeenCalled();
          throw rollback;
        });
      })
      .then(
        () => {
          throw new Error("Expected scenario rollback");
        },
        (error: unknown) => {
          if (error !== rollback) {
            throw error;
          }
        },
      );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

it("hides links with hidden endpoints and keeps a separately deleted link hidden", async () => {
  await getDrizzle({}).transaction(async (tx) => {
    const categories = await installation(tx, tmpdir());
    for (const table of [Article, Placement]) {
      const name = sql.identifier(getTableName(table));
      await tx.execute(
        sql`CREATE TEMP TABLE ${name} (LIKE public.${name} INCLUDING ALL) ON COMMIT DROP`,
      );
    }
    const config = new PlacementConfiguration();
    delete config.repository.recordRoute;
    const repository = new PlacementRepository(config);
    repository.db = tx;
    const links = new PlacementService(repository);
    const category = await categories.create({
      data: { slug: "test-" + randomUUID() },
    });
    const [article] = await tx
      .insert(Article)
      .values({ slug: "test-" + randomUUID() })
      .returning();
    const { id } = await links.create({
      data: { categoryId: category.id, articleId: article.id },
    });
    expect(await links.count()).toBe(1);
    const hidden = await categories.repository.deleteFirstByField(
      "slug",
      category.slug,
    );
    expect(await links.count()).toBe(0);
    expect(await links.findById({ id })).toBeFalsy();
    expect(await links.find({ params: { deleted: "only" } })).toHaveLength(0);
    await categories.restore({
      id: category.id,
      deletedAt: hidden.deletedAt.toISOString(),
    });
    expect(await links.count()).toBe(1);
    await links.delete({ id });
    expect(await links.count()).toBe(0);
    const [removed] = await links.find({ params: { deleted: "only" } });
    await links.restore({ id, deletedAt: removed.deletedAt!.toISOString() });
    expect(await links.findById({ id })).toMatchObject({ id, deletedAt: null });
    await links.delete({ id });
    const [again] = await tx.select().from(Placement);
    await expect(
      links.destroy({
        id,
        deletedAt: removed.deletedAt!.toISOString(),
        confirm: true,
      }),
    ).rejects.toThrow("Conflict");
    await links.destroy({
      id,
      deletedAt: again.deletedAt!.toISOString(),
      confirm: true,
    });
    expect(await tx.select().from(Placement)).toHaveLength(0);
    expect(await categories.count()).toBe(1);
  });
});

it("limits after filtering, authorizes the deleted list and rejects stale permanent deletion", async () => {
  const host = new URL(serverHost);
  expect(["localhost", "127.0.0.1", "[::1]"]).toContain(host.hostname);
  const secret = process.env.RBAC_SECRET_KEY;
  if (!secret) throw new Error("Scenario requires the local API secret");
  const headers = { "X-RBAC-SECRET-KEY": secret };
  const options = { headers };
  const db = getDrizzle({});
  const slug = "issue603-" + randomUUID();
  const ids = [randomUUID(), randomUUID(), randomUUID()].sort();
  const id = ids[1];
  const params = {
    filters: { and: [{ column: "slug", method: "like", value: slug + "%" }] },
    limit: 2,
  };
  const deleted = { ...params, deleted: "only" };
  const url = serverHost + route;
  await db
    .insert(Table)
    .values(ids.map((id, i) => ({ id, slug: slug + "-" + i })));
  try {
    await blogModuleCategoryApi.delete({ id, options });
    const visible = await blogModuleCategoryApi.find({
      params,
      options,
      metadataOnly: true,
    });
    expect(visible?.map((x) => x.id)).toEqual([ids[0], ids[2]]);
    expect(await blogModuleCategoryApi.count({ params, options })).toBe(2);
    const grouped = {
      ...params,
      filters: {
        ...params.filters,
        or: [
          { column: "id", method: "eq" as const, value: id },
          { column: "slug", method: "eq" as const, value: id },
        ],
      },
    };
    expect(
      await blogModuleCategoryApi.find({
        params: grouped,
        options,
        metadataOnly: true,
      }),
    ).toEqual([]);
    expect(
      await blogModuleCategoryApi.count({ params: grouped, options }),
    ).toBe(0);
    expect(
      await blogModuleCategoryApi.find({
        params: { ...grouped, deleted: "only" },
        options,
        metadataOnly: true,
      }),
    ).toMatchObject([{ id }]);
    expect((await fetch(url + "/" + id, { headers })).status).toBe(404);
    for (const path of ["", "/count", "/" + id]) {
      const response = await fetch(url + path + "?deleted=only");
      expect([401, 403]).toContain(response.status);
    }
    expect(
      await blogModuleCategoryApi.count({ params: deleted, options }),
    ).toBe(1);
    const rows = await blogModuleCategoryApi.find({ params: deleted, options });
    expect(rows).toMatchObject([{ id, slug: slug + "-1" }]);
    const deletedAt = rows![0].deletedAt!;
    const detail = await blogModuleCategoryApi.findById({
      id,
      params: { deleted: "only" },
      options,
    });
    expect(detail?.deletedAt).toEqual(deletedAt);
    const unconfirmed = await fetch(url + "/" + id + "/destroy", {
      method: "DELETE",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ deletedAt }),
    });
    expect(unconfirmed.status).toBe(400);
    await blogModuleCategoryApi.restore({ id, deletedAt, options });
    expect(await blogModuleCategoryApi.count({ params, options })).toBe(3);
    await blogModuleCategoryApi.delete({ id, options });
    await expect(
      blogModuleCategoryApi.destroy({ id, deletedAt, confirm: true, options }),
    ).rejects.toThrow();
    const [current] = await db.select().from(Table).where(eq(Table.id, id));
    expect(
      await blogModuleCategoryApi.destroy({
        id,
        deletedAt: current.deletedAt!,
        confirm: true,
        options,
      }),
    ).toEqual({ id, destroyed: true });
    expect(await db.select().from(Table).where(eq(Table.id, id))).toHaveLength(
      0,
    );
    expect(
      await blogModuleCategoryApi.count({ params: deleted, options }),
    ).toBe(0);
    const raceId = ids[0];
    await blogModuleCategoryApi.delete({ id: raceId, options });
    const [race] = await db.select().from(Table).where(eq(Table.id, raceId));
    const version = { id: raceId, deletedAt: race.deletedAt!, options };
    const results = await Promise.allSettled([
      blogModuleCategoryApi.restore(version),
      blogModuleCategoryApi.destroy({ ...version, confirm: true }),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const remaining = await db.select().from(Table).where(eq(Table.id, raceId));
    if (results[0].status === "fulfilled") {
      expect(remaining).toMatchObject([{ id: raceId, deletedAt: null }]);
    } else {
      expect(remaining).toHaveLength(0);
    }
  } finally {
    await db.delete(Table).where(inArray(Table.id, ids));
  }
}, 60000);

it("transfers protected material across the configured module catalog twice", async () => {
  const directory = await mkdtemp(join(tmpdir(), "sps-603-catalog-"));
  try {
    const child = spawnSync(
      "bun",
      [
        "--no-env-file",
        join(__dirname, "snapshot.ts"),
        join(directory, "complete"),
      ],
      {
        cwd: join(__dirname, "../../../../.."),
        env: { ...process.env, NODE_ENV: "test" },
        encoding: "utf8",
        timeout: 60000,
      },
    );
    if (child.error) throw child.error;
    if (child.status !== 0 || child.signal) {
      throw new Error(child.stderr || String(child.signal ?? child.status));
    }
    const report = JSON.parse(child.stdout.trim().split("\n").at(-1)!);
    expect(report.sourceId).not.toEqual(report.widgetId);
    expect(report.entities).toBeLessThan(report.tables);
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
}, 65000);
