/**
 * BDD Suite: replaying records on a second installation.
 * Given different local IDs, when an operator replays a JSON dump, then
 * links and cascade membership follow the accepted local revision.
 */
import fs from "node:fs/promises";
import {
  DatabaseRepository,
  withConsistencyTransaction,
  consistencyContext,
  type IConfiguration,
  type ISeedResult,
} from "@sps/shared-backend-api";
import { Configuration as CategoryConfiguration } from "@sps/blog/models/category/backend/app/api/src/lib/configuration";
import { Configuration as BlogWebsiteBuilderConfiguration } from "@sps/blog/relations/widgets-to-website-builder-module-widgets/backend/app/api/src/lib/configuration";
import { Configuration as SocialWebsiteBuilderConfiguration } from "@sps/social/relations/widgets-to-website-builder-module-widgets/backend/app/api/src/lib/configuration";
import { Configuration as RbacWebsiteBuilderConfiguration } from "@sps/rbac/relations/widgets-to-website-builder-module-widgets/backend/app/api/src/lib/configuration";
import { Configuration as RbacCrmConfiguration } from "@sps/rbac/relations/widgets-to-crm-module-widgets/backend/app/api/src/lib/configuration";
import { Configuration as RbacEcommerceConfiguration } from "@sps/rbac/relations/widgets-to-ecommerce-module-widgets/backend/app/api/src/lib/configuration";

import { randomUUID } from "node:crypto";
import { getTableName, sql } from "drizzle-orm";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";

afterAll(async () => {
  await getPostgresClient().end();
  await resetPostgresClient();
});

it("exports only the cascade of the accepted deletion under the local ID", async () => {
  const directory = await fs.mkdtemp(join(tmpdir(), "sps-cascade-seed-"));
  const rollback = new Error("Roll back isolated categories");
  try {
    await expect(
      withConsistencyTransaction(getDrizzle({}), async () => {
        const tx = consistencyContext.getStore()!.database;
        const config = new CategoryConfiguration();
        const table = config.repository.Table;
        const name = sql.identifier(getTableName(table));
        await tx.execute(
          sql`CREATE TEMP TABLE ${name} (LIKE public.${name} INCLUDING ALL) ON COMMIT DROP`,
        );
        const slug = randomUUID();
        const id = randomUUID();
        const [local] = await tx
          .insert(table)
          .values({ id, slug, updatedAt: new Date(0) })
          .returning();
        const source = {
          ...local,
          id: randomUUID(),
          updatedAt: new Date(1000),
          deletedAt: null,
        };
        const member = { operation: randomUUID(), position: 0 };
        const hidden = {
          ...source,
          updatedAt: new Date(2000),
          deletedAt: new Date(2000),
        };
        const configOut = new CategoryConfiguration();
        config.repository.dump.directory = directory;
        configOut.repository.dump.directory = join(directory, "out");
        const recipient = new DatabaseRepository(config);
        const exporter = new DatabaseRepository(configOut);
        async function apply<T extends { id: string }>(row: T) {
          await fs.writeFile(
            join(directory, row.id + ".json"),
            JSON.stringify(row),
          );
          await recipient.seed();
        }
        async function exported(localId = id) {
          await exporter.dump();
          return JSON.parse(
            await fs.readFile(
              join(directory, "out", localId + ".json"),
              "utf8",
            ),
          );
        }
        await apply(source);
        for (const invalid of [
          { ...source, __cascade: member },
          { ...hidden, __cascade: { ...member, operation: "invalid" } },
          { ...hidden, __cascade: { ...member, position: -1 } },
          { ...hidden, __cascade: { ...member, position: 1.5 } },
          { ...hidden, __cascade: { ...member, position: 2147483648 } },
        ]) {
          await expect(apply(invalid)).rejects.toThrow(
            /Validation error.*cascade/,
          );
        }
        expect((await exported()).deletedAt).toBeNull();
        const cascade = { ...hidden, __cascade: member };
        await apply(cascade);
        await apply(cascade);
        expect(await exported()).toMatchObject({
          id,
          deletedAt: hidden.deletedAt.toISOString(),
          __cascade: member,
        });
        const child = { ...hidden, id: randomUUID(), slug: randomUUID() };
        const position = { ...member, position: 1 };
        await expect(apply({ ...child, __cascade: member })).rejects.toThrow(
          /Conflict error.*cascade/,
        );
        await apply({ ...child, __cascade: position });
        expect((await exported(child.id)).__cascade).toEqual(position);
        const independent = { ...hidden, id: randomUUID(), slug: randomUUID() };
        await apply(independent);
        expect(await exported(independent.id)).not.toHaveProperty("__cascade");
        await expect(
          apply({
            ...hidden,
            __cascade: { ...member, operation: randomUUID() },
          }),
        ).rejects.toThrow(/Conflict error.*version/);
        expect((await exported()).__cascade).toEqual(member);
        await apply({ ...hidden, updatedAt: new Date(3000) });
        await apply(cascade);
        expect(await exported()).not.toHaveProperty("__cascade");
        throw rollback;
      }),
    ).rejects.toBe(rollback);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

describe("Widget relation seed replay", () => {
  describe.each([
    [
      "blog: widgets-to-website-builder-module-widgets",
      BlogWebsiteBuilderConfiguration,
      "blog",
      "website-builder",
      "websiteBuilderModuleWidgetId",
    ] as const,
    [
      "social: widgets-to-website-builder-module-widgets",
      SocialWebsiteBuilderConfiguration,
      "social",
      "website-builder",
      "websiteBuilderModuleWidgetId",
    ] as const,
    [
      "rbac: widgets-to-website-builder-module-widgets",
      RbacWebsiteBuilderConfiguration,
      "rbac",
      "website-builder",
      "websiteBuilderModuleWidgetId",
    ] as const,
    [
      "rbac: widgets-to-crm-module-widgets",
      RbacCrmConfiguration,
      "rbac",
      "crm",
      "crmModuleWidgetId",
    ] as const,
    [
      "rbac: widgets-to-ecommerce-module-widgets",
      RbacEcommerceConfiguration,
      "rbac",
      "ecommerce",
      "ecommerceModuleWidgetId",
    ] as const,
  ])("%s", (_name, Constructor, ownerModule, targetModule, targetField) => {
    it.each([true, false])(
      "retains a single pair and preserves newer edits after ID remapping (existing %s)",
      async (existing) => {
        const directory = await fs.mkdtemp(join(tmpdir(), "sps-widget-seed-"));
        const rollback = new Error("Roll back isolated widget links");
        try {
          await expect(
            withConsistencyTransaction(getDrizzle({}), async () => {
              const tx = consistencyContext.getStore()!.database;
              const config: IConfiguration = new Constructor();
              const Table = config.repository.Table;
              const name = sql.identifier(getTableName(Table));
              await tx.execute(
                sql`CREATE TEMP TABLE ${name} (LIKE public.${name} INCLUDING ALL) ON COMMIT DROP`,
              );
              config.repository.dump.directory = directory;
              const repository = new DatabaseRepository(config);
              const owner = randomUUID(),
                target = randomUUID();
              const dump = {
                id: randomUUID(),
                widgetId: randomUUID(),
                [targetField]: randomUUID(),
                orderIndex: 2,
                updatedAt: new Date(1000),
              };
              await fs.writeFile(
                join(directory, dump.id + ".json"),
                JSON.stringify(dump),
              );
              const seeds: ISeedResult[] = [
                {
                  module: ownerModule,
                  type: "model",
                  name: "widget",
                  seeds: [{ dump: { id: dump.widgetId }, new: { id: owner } }],
                },
                {
                  module: targetModule,
                  type: "model",
                  name: "widget",
                  seeds: [
                    { dump: { id: dump[targetField] }, new: { id: target } },
                  ],
                },
              ];
              const id = existing ? randomUUID() : dump.id;
              if (existing)
                await tx.insert(Table).values({
                  id,
                  widgetId: owner,
                  [targetField]: target,
                  orderIndex: 1,
                  updatedAt: new Date(0),
                });
              await repository.seed({ seeds });
              await repository.seed({ seeds });
              expect(await tx.select().from(Table)).toMatchObject([
                { id, widgetId: owner, [targetField]: target, orderIndex: 2 },
              ]);
              await tx
                .update(Table)
                .set({ updatedAt: new Date(3000), orderIndex: 7 });
              await fs.writeFile(
                join(directory, dump.id + ".json"),
                JSON.stringify({
                  ...dump,
                  orderIndex: 3,
                  updatedAt: new Date(2000),
                }),
              );
              await repository.seed({ seeds });
              expect(await tx.select().from(Table)).toMatchObject([
                { id, orderIndex: 7 },
              ]);
              throw rollback;
            }),
          ).rejects.toBe(rollback);
        } finally {
          await fs.rm(directory, { recursive: true, force: true });
        }
      },
    );
  });
});
