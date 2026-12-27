/**
 * BDD Suite: Repeated Host metadata imports.
 * Given an installation that assigns new IDs and may have prior copies
 * When a snapshot is loaded again in a different row order
 * Then the same metadata, page and file links are reused without editing unrelated rows.
 */
import fs from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { getTableName, sql } from "drizzle-orm";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import {
  DatabaseRepository,
  withConsistencyTransaction,
  consistencyContext,
  type IConfiguration,
  type ISeedResult,
} from "@sps/shared-backend-api";
import { Configuration } from "@sps/host/models/metadata/backend/app/api/src/lib/configuration";
import { Configuration as MetadataToFiles } from "@sps/host/relations/metadata-to-file-storage-module-files/backend/app/api/src/lib/configuration";
import { Configuration as PagesToMetadata } from "./configuration";

afterAll(async () => {
  await getPostgresClient().end();
  await resetPostgresClient();
});

it("keeps local metadata copies intact and reuses the same placement IDs on replay", async () => {
  const directory = await fs.mkdtemp(join(tmpdir(), "sps-host-metadata-"));
  const rollback = new Error("Roll back isolated metadata records");
  try {
    await expect(
      withConsistencyTransaction(getDrizzle({}), async () => {
        const tx = consistencyContext.getStore()!.database;
        const metadata = {
          id: randomUUID(),
          title: "Guide",
          description: "Page summary",
          createdAt: new Date(1000),
          updatedAt: new Date(2000),
        };
        const page = {
          id: randomUUID(),
          metadataId: metadata.id,
          pageId: randomUUID(),
          updatedAt: new Date(2000),
        };
        const file = {
          id: randomUUID(),
          metadataId: metadata.id,
          fileStorageModuleFileId: randomUUID(),
          updatedAt: new Date(2000),
        };
        const setup = async (
          config: IConfiguration,
          dump: Record<string, unknown>,
        ) => {
          const Table = config.repository.Table;
          const table = sql.identifier(getTableName(Table));
          await tx.execute(
            sql`CREATE TEMP TABLE ${table} (LIKE public.${table} INCLUDING ALL) ON COMMIT DROP`,
          );
          const path = join(directory, config.repository.seed.name);
          await fs.mkdir(path);
          await fs.writeFile(
            join(path, dump.id + ".json"),
            JSON.stringify(dump),
          );
          config.repository.dump.directory = path;
          return new DatabaseRepository(config);
        };
        const records = await setup(new Configuration(), metadata);
        const pages = await setup(new PagesToMetadata(), page);
        const files = await setup(new MetadataToFiles(), file);
        const [copy, other] = [randomUUID(), randomUUID()].sort();
        const unrelated = {
          ...metadata,
          id: randomUUID(),
          description: "Local text",
        };
        await tx
          .insert(records.Table)
          .values([
            unrelated,
            { ...metadata, id: other },
            { ...metadata, id: copy },
          ]);
        const pageId = randomUUID(),
          fileId = randomUUID();
        for (let index = 0; index < 2; index++) {
          const mapped = await records.seed();
          expect(mapped.seeds.map((record) => record.new.id)).toEqual([copy]);
          const seeds: ISeedResult[] = [
            mapped,
            {
              module: "host",
              type: "model",
              name: "page",
              seeds: [{ dump: { id: page.pageId }, new: { id: pageId } }],
            },
            {
              module: "file-storage",
              type: "model",
              name: "file",
              seeds: [
                {
                  dump: { id: file.fileStorageModuleFileId },
                  new: { id: fileId },
                },
              ],
            },
          ];
          await pages.seed({ seeds });
          await files.seed({ seeds });
          expect(await tx.select().from(pages.Table)).toMatchObject([
            { id: page.id, pageId, metadataId: copy },
          ]);
          expect(await tx.select().from(files.Table)).toMatchObject([
            { id: file.id, fileStorageModuleFileId: fileId, metadataId: copy },
          ]);
          const saved = await tx.select().from(records.Table);
          expect(saved).toHaveLength(3);
          expect(saved).toContainEqual(expect.objectContaining(unrelated));
        }
        throw rollback;
      }),
    ).rejects.toBe(rollback);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
