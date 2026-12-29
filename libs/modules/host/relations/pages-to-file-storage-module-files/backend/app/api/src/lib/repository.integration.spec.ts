/**
 * BDD Suite: Page covers after publication and import.
 *
 * Given: a Page has different file variants and two covers share a position.
 * When: a reader lists its files, pages through covers or a publisher replays a dump.
 * Then: the reader sees all allowed variants by default and each selected cover once.
 * Import preserves each placement's UUID, remapped endpoints and current grant.
 */
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  consistencyContext,
  createAppAssembly,
  queryBuilder,
  withConsistencyDatabase,
  type FindServiceProps,
  type ISeedResult,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import {
  sql,
  getTableName,
  inArray,
  relations as defineRelations,
} from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { Table as Page } from "@sps/host/models/page/backend/repository/database";
import { Table as Cover } from "@sps/host/relations/pages-to-file-storage-module-files/backend/repository/database";
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { createService as createPermission } from "@sps/rbac/models/permission/backend/app/api/src/lib/bootstrap";
import { createService as createPage } from "@sps/host/models/page/backend/app/api/src/lib/bootstrap";
import { createService as createFile } from "@sps/file-storage/models/file/backend/app/api/src/lib/bootstrap";
import {
  route,
  type IModel,
} from "@sps/host/relations/pages-to-file-storage-module-files/sdk/model";
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER } from "@sps/shared-utils";
import { createService } from "./bootstrap";
import { Configuration } from "./configuration";
import { Repository } from "./repository";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

function pageFileFixtures() {
  const assembly = createAppAssembly();
  configureSubjectRecordAccess(assembly);
  const pages = createPage(assembly);
  const files = createFile(assembly);
  const pageIds: string[] = [];
  const createFixturePage = async () => {
    const page = await pages.create({
      data: { slug: randomUUID(), url: "/" + randomUUID() },
    });
    pageIds.push(page.id);
    return page;
  };
  const readPages = () =>
    pages.find({
      params: {
        filters: { and: [{ column: "id", method: "inArray", value: pageIds }] },
      },
    });
  const createFixtureFile = () =>
    files.create({
      data: {
        slug: randomUUID(),
        file: "https://example.invalid/" + randomUUID() + ".png",
        mimeType: "image/png",
      },
    });
  const placements = createService(assembly);
  const createPlacement = async (
    pageId: string,
    variant: string,
    orderIndex: number,
  ) => {
    const file = await createFixtureFile();
    return placements.create({
      data: {
        pageId,
        fileStorageModuleFileId: file.id,
        variant,
        orderIndex,
      },
    });
  };
  return {
    assembly,
    readPages,
    placements,
    createFixturePage,
    createFixtureFile,
    createPlacement,
  };
}

// An extension can name its Drizzle relation independently of Host's HTTP API.
const schema = {
  pages: Page,
  covers: Cover,
  pageRelations: defineRelations(Page, ({ many }) => ({ covers: many(Cover) })),
  coverRelations: defineRelations(Cover, ({ one }) => ({
    page: one(Page, { fields: [Cover.pageId], references: [Page.id] }),
  })),
};

function pageDatabase() {
  return drizzle(getPostgresClient(), { schema });
}

async function withRollback(
  run: (
    database: Pick<ReturnType<typeof pageDatabase>, "query">,
  ) => Promise<void>,
) {
  const rollback = new Error("rollback page-file fixtures");
  try {
    await pageDatabase().transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        await run(tx);
        throw rollback;
      }),
    );
  } catch (error) {
    if (error === rollback) return;
    throw error;
  }
  throw new Error("Expected the page-file transaction to roll back");
}

it("lists pages by ID when the reader requests no order", async () => {
  const { readPages, createFixturePage } = pageFileFixtures();
  await withRollback(async () => {
    const ids = [
      (await createFixturePage()).id,
      (await createFixturePage()).id,
    ];
    expect((await readPages()).map(({ id }) => id)).toEqual(ids.sort());
  });
  expect(await readPages()).toEqual([]);
});

it("lists every file variant and paginates only covers in the requested order when filtered", async () => {
  const { placements, createFixturePage, createPlacement } = pageFileFixtures();
  const ids: string[] = [];
  await withRollback(async () => {
    const page = await createFixturePage();
    for (let i = 0; i < 3; i++) {
      ids.push((await createPlacement(page.id, "cover", 0)).id);
    }

    // Move the middle ID last so sorting by ID alone cannot pass in either direction.
    const [first, last, second] = [...ids].sort();
    await placements.update({ id: last, data: { orderIndex: 9 } });
    const regular = await createPlacement(page.id, "default", 3);
    const hidden = await createPlacement(page.id, "hidden", 6);
    ids.push(regular.id, hidden.id);

    const byPage = { column: "pageId", method: "eq", value: page.id } as const;
    const all = await placements.find({
      params: { filters: { and: [byPage] } },
    });
    expect(all.map(({ id }) => id)).toEqual([
      first,
      second,
      regular.id,
      hidden.id,
      last,
    ]);

    const covers = async (params: FindServiceProps["params"]) => {
      const rows = await placements.find({
        params: {
          ...params,
          filters: {
            and: [byPage, { column: "variant", method: "eq", value: "cover" }],
          },
        },
      });
      return rows.map(({ id }) => id);
    };

    const ascending = { column: "orderIndex", method: "asc" } as const;
    const descending = { column: "orderIndex", method: "desc" } as const;
    const pageOfTwo = { orderBy: { and: [descending] }, limit: 2 };
    expect(await covers({ ...pageOfTwo, offset: 0 })).toEqual([last, first]);
    expect(await covers({ ...pageOfTwo, offset: 2 })).toEqual([second]);
    expect(
      await covers({
        orderBy: { and: [ascending, { column: "id", method: "desc" }] },
      }),
    ).toEqual([second, first, last]);
  });
  expect(
    await placements.find({
      params: {
        filters: { and: [{ column: "id", method: "inArray", value: ids }] },
      },
    }),
  ).toEqual([]);
});

it("lets a Drizzle extension order pages and their attached covers independently", async () => {
  const { readPages, createFixturePage, createPlacement } = pageFileFixtures();
  await withRollback(async (database) => {
    const page = await createFixturePage();
    const emptyPage = await createFixturePage();
    const first = await createPlacement(page.id, "cover", 1);
    const last = await createPlacement(page.id, "cover", 9);
    const ids = [page.id, emptyPage.id];
    const read = async (
      pageOrder: "asc" | "desc",
      coverOrder: "asc" | "desc",
    ) => {
      const rows = await database.query.pages.findMany({
        columns: { id: true },
        where: inArray(Page.id, ids),
        orderBy: (table, queryFunctions) =>
          queryBuilder.orderBy<typeof Page>({
            table,
            queryFunctions,
            orderBy: { column: "id", method: pageOrder },
          }),
        with: {
          covers: queryBuilder.populate<typeof Cover>(
            {
              covers: {
                orderBy: { column: "orderIndex", method: coverOrder },
              },
            },
            "covers",
          ),
        },
      });
      return rows.map(({ id, covers }) => ({
        id,
        covers: covers.map((cover) => cover.id),
      }));
    };
    const byId = [...ids].sort();
    const expected = (orderedIds: string[], covers: string[]) =>
      orderedIds.map((id) => ({ id, covers: id === page.id ? covers : [] }));
    expect(await read("asc", "desc")).toEqual(
      expected(byId, [last.id, first.id]),
    );
    expect(await read("desc", "asc")).toEqual(
      expected(byId.reverse(), [first.id, last.id]),
    );
  });
  expect(await readPages()).toEqual([]);
});

it("replays a dump by stable link ID with remapped endpoints, even after changing the cover", async () => {
  const directory = await fs.mkdtemp(join(tmpdir(), "sps-page-file-seed-"));
  const { assembly, createFixturePage, createFixtureFile } = pageFileFixtures();
  const permissions = createPermission(assembly);
  const configuration = new Configuration();
  const fixtureIds = new Set<string>();
  const permissionIds = new Map<string, string>();
  configuration.repository.dump.directory = directory;
  const repository = new Repository(configuration, assembly);
  const relations = createService(assembly).withRepository(repository);
  const rollback = new Error("rollback page-file seed fixtures");
  const grantPaths = () => [...fixtureIds].map((id) => route + "/" + id);
  const grants = () =>
    permissions.find({
      params: {
        filters: {
          and: [
            { column: "type", method: "eq", value: "HTTP" },
            { column: "method", method: "eq", value: "GET" },
            { column: "path", method: "inArray", value: grantPaths() },
          ],
        },
      },
    });

  try {
    await expect(
      withConsistencyTransaction(getDrizzle({}), async () => {
        const tx = consistencyContext.getStore()!.database;
        const table = sql.identifier(getTableName(Cover));
        await tx.execute(
          sql`CREATE TEMP TABLE ${table} (LIKE public.${table} INCLUDING ALL) ON COMMIT DROP`,
        );
        const sourcePage = await createFixturePage();
        const targetPage = await createFixturePage();
        const sourceFile = await createFixtureFile();
        const sourceReplacement = await createFixtureFile();
        const targetFile = await createFixtureFile();
        const targetReplacement = await createFixtureFile();
        const callerProvidedId = randomUUID();
        const placement = {
          id: callerProvidedId,
          pageId: sourcePage.id,
          fileStorageModuleFileId: sourceFile.id,
          variant: "cover",
          orderIndex: 0,
          createdAt: new Date("2026-01-15T12:00:00.000Z"),
        };
        const original = await relations.create({ data: placement });
        const duplicate = await relations.create({ data: placement });
        fixtureIds.add(original.id);
        fixtureIds.add(duplicate.id);
        expect(original.id).not.toBe(callerProvidedId);
        expect(duplicate.id).not.toBe(callerProvidedId);
        expect(original.id).not.toBe(duplicate.id);
        const dump = await relations.dump();
        expect(dump.dumps.map(({ id }) => id).sort()).toEqual(
          [...fixtureIds].sort(),
        );

        // The target installation has imported each endpoint with its own UUIDs.
        const seeds: ISeedResult[] = [
          {
            module: "host",
            name: "page",
            type: "model",
            seeds: [{ dump: sourcePage, new: targetPage }],
          },
          {
            module: "file-storage",
            name: "file",
            type: "model",
            seeds: [
              { dump: sourceFile, new: targetFile },
              { dump: sourceReplacement, new: targetReplacement },
            ],
          },
        ];
        // Recipient has no local copies yet. The permission records are
        // imported independently of the link and must not be duplicated.
        await tx.delete(Cover).where(inArray(Cover.id, [...fixtureIds]));
        const seeded = await relations.seed({ seeds });
        expect(seeded.seeds.map(({ new: row }) => row.id).sort()).toEqual(
          [...fixtureIds].sort(),
        );
        expect((await grants()).map(({ path }) => path).sort()).toEqual(
          grantPaths().sort(),
        );
        for (const grant of await grants())
          permissionIds.set(grant.path, grant.id);
        for (const record of seeded.seeds.map(({ new: row }) => row)) {
          expect(record.pageId).toBe(targetPage.id);
          expect(record.fileStorageModuleFileId).toBe(targetFile.id);
        }

        const localEdit = await relations.update({
          id: original.id,
          data: {
            id: callerProvidedId,
            fileStorageModuleFileId: targetReplacement.id,
            variant: "default",
            orderIndex: 3,
            className: "local-class",
          },
        });
        expect(localEdit).toMatchObject({
          id: original.id,
          fileStorageModuleFileId: targetReplacement.id,
        });
        const repeated = await relations.seed({ seeds });
        expect(repeated.seeds.map(({ new: row }) => row.id).sort()).toEqual(
          [...fixtureIds].sort(),
        );
        expect(await relations.findById({ id: original.id })).toEqual(
          localEdit,
        );

        const pathname = join(directory, original.id + ".json");
        const sourceSnapshot: IModel = JSON.parse(
          await fs.readFile(pathname, "utf8"),
        );
        await fs.writeFile(
          pathname,
          JSON.stringify({
            ...sourceSnapshot,
            fileStorageModuleFileId: sourceReplacement.id,
            variant: "cover",
            orderIndex: 9,
            className: "source-class",
            updatedAt: new Date(localEdit!.updatedAt.getTime() + 1000),
          }),
        );
        await relations.seed({ seeds });
        expect(await relations.findById({ id: original.id })).toMatchObject({
          id: original.id,
          fileStorageModuleFileId: targetReplacement.id,
          variant: "cover",
          orderIndex: 9,
          className: "source-class",
        });
        expect(await relations.findById({ id: duplicate.id })).toMatchObject({
          id: duplicate.id,
          fileStorageModuleFileId: targetFile.id,
          variant: "cover",
          orderIndex: 0,
        });
        const targetRows = await relations.find({
          params: {
            filters: {
              and: [{ column: "pageId", method: "eq", value: targetPage.id }],
            },
          },
        });
        expect(targetRows).toHaveLength(2);
        await relations.dump();
        await relations.seed({ seeds: [] });
        expect(
          await relations.find({
            params: {
              filters: {
                and: [{ column: "pageId", method: "eq", value: targetPage.id }],
              },
            },
          }),
        ).toEqual(targetRows);
        expect(
          new Map((await grants()).map(({ path, id }) => [path, id])),
        ).toEqual(permissionIds);
        throw rollback;
      }),
    ).rejects.toBe(rollback);
    expect(
      await repository.find({
        params: {
          filters: {
            and: [{ column: "id", method: "inArray", value: [...fixtureIds] }],
          },
        },
      }),
    ).toEqual([]);
    expect(await grants()).toEqual([]);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
