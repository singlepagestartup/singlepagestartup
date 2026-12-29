/**
 * BDD Suite: replacing an archived primary store or assignment.
 * Given an administrator has moved the current choice to trash,
 * when a replacement is created directly or applied from a dump,
 * then only that replacement is active and restoring the original cannot displace it.
 */
import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getTableName, sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import {
  activeRecord,
  consistencyContext,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Table as Store } from "@sps/ecommerce/models/store/backend/repository/database";
import { Configuration as StoreConfiguration } from "@sps/ecommerce/models/store/backend/app/api/src/lib/configuration";
import { Repository as StoreRepository } from "@sps/ecommerce/models/store/backend/app/api/src/lib/repository";
import { Service as StoreService } from "@sps/ecommerce/models/store/backend/app/api/src/lib/service";
import { Table as TaskStage } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
import { Configuration as TaskStageConfiguration } from "@sps/crm/relations/tasks-to-stages/backend/app/api/src/lib/configuration";
import { Repository as TaskStageRepository } from "@sps/crm/relations/tasks-to-stages/backend/app/api/src/lib/repository";
import { Table as Participant } from "@sps/rbac/relations/subjects-to-crm-module-tasks/backend/repository/database";
import { Configuration as ParticipantConfiguration } from "@sps/rbac/relations/subjects-to-crm-module-tasks/backend/app/api/src/lib/configuration";
import { Repository as ParticipantRepository } from "@sps/rbac/relations/subjects-to-crm-module-tasks/backend/app/api/src/lib/repository";
import { Table as TaskFunnel } from "@sps/crm/relations/funnels-to-tasks/backend/repository/database";
import { Table as OfferFunnel } from "@sps/ecommerce/relations/stores-to-products-to-crm-module-funnels/backend/repository/database";
import { Table as OfferLink } from "@sps/ecommerce/relations/stores-to-products-to-stores-to-products/backend/repository/database";
import { Table as SubjectWallet } from "@sps/rbac/relations/subjects-to-billing-module-wallets/backend/repository/database";
import { Table as SubjectProduct } from "@sps/rbac/relations/subjects-to-ecommerce-module-products/backend/repository/database";
import { Table as SubjectStore } from "@sps/rbac/relations/subjects-to-ecommerce-module-stores/backend/repository/database";
import { Table as SubjectChat } from "@sps/rbac/relations/subjects-to-social-module-chats/backend/repository/database";
import { Table as ChatFile } from "@sps/social/relations/chats-to-file-storage-module-files/backend/repository/database";
import { Table as ChatThread } from "@sps/social/relations/chats-to-threads/backend/repository/database";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
});

async function isolated(
  table: PgTable,
  run: (db: ReturnType<typeof getDrizzle>) => Promise<void>,
) {
  const rollback = new Error("Roll back isolated choices");
  try {
    await withConsistencyTransaction(getDrizzle({}), async () => {
      const db = consistencyContext.getStore()!.database;
      const name = sql.identifier(getTableName(table));
      await db.execute(
        sql`CREATE TEMP TABLE ${name} (LIKE public.${name} INCLUDING ALL) ON COMMIT DROP`,
      );
      await run(db);
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) {
      throw error;
    }
  }
}

it("allows restoring a primary store only after its replacement moves to trash", async () => {
  await isolated(Store, async (db) => {
    const stores = new StoreService(
      new StoreRepository(new StoreConfiguration()),
    );
    const createPrimary = () =>
      stores.create({ data: { variant: "primary", slug: randomUUID() } });
    const first = await createPrimary();
    const archived = await stores.delete({ id: first.id });
    const restore = () =>
      stores.restore({
        id: first.id,
        deletedAt: archived.deletedAt!.toISOString(),
      });
    const second = await createPrimary();
    await expect(withConsistencyTransaction(db, restore)).rejects.toThrow(
      "Conflict error",
    );
    expect((await stores.storefront()).id).toBe(second.id);
    expect(
      await stores.findById({ id: first.id, params: { deleted: "only" } }),
    ).toMatchObject({
      id: first.id,
      deletedAt: archived.deletedAt,
    });
    await stores.delete({ id: second.id });
    await restore();
    expect((await stores.storefront()).id).toBe(first.id);
  });
});

it("replays a dump even when the new primary store file comes before the deletion", async () => {
  const directory = await mkdtemp(join(tmpdir(), "sps-primary-store-"));
  try {
    await isolated(Store, async (db) => {
      const config = new StoreConfiguration();
      config.repository.dump.directory = directory;
      const stores = new StoreRepository(config);
      const [old] = await db
        .insert(Store)
        .values({
          variant: "primary",
          slug: randomUUID(),
          updatedAt: new Date(0),
        })
        .returning();
      const replacement = {
        ...old,
        id: randomUUID(),
        slug: randomUUID(),
        updatedAt: new Date(2000),
      };
      const deleted = {
        ...old,
        deletedAt: new Date(1000),
        updatedAt: new Date(1000),
      };
      await writeFile(
        join(directory, "01-new.json"),
        JSON.stringify(replacement),
      );
      await writeFile(join(directory, "02-old.json"), JSON.stringify(deleted));
      await stores.seed();
      await stores.seed();
      expect(await stores.findByField("variant", "primary")).toMatchObject([
        { id: replacement.id },
      ]);
      expect(
        await stores.findByField("variant", "primary", "only"),
      ).toMatchObject([{ id: old.id }]);
    });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

it("recreates a deleted current stage once when provisioning the task twice", async () => {
  await isolated(TaskStage, async (db) => {
    const stages = new TaskStageRepository(new TaskStageConfiguration());
    const stage = {
      taskId: randomUUID(),
      stageId: randomUUID(),
      variant: "current",
      status: "active",
      kind: "stage-state",
      revision: 1,
      assignmentRevision: 1,
      operationKey: randomUUID(),
      operationDigest: "initial",
      detail: {},
    } satisfies typeof TaskStage.$inferInsert;
    await stages.addStageStates([stage]);
    const [first] = await db.select().from(TaskStage);
    await stages.delete({ id: first.id });
    await stages.addStageStates([stage]);
    await stages.addStageStates([stage]);
    const rows = await db.select().from(TaskStage);
    expect(rows.filter((row) => row.deletedAt)).toMatchObject([
      { id: first.id },
    ]);
    expect(rows.filter((row) => !row.deletedAt)).toMatchObject([stage]);
  });
});

it("keeps the previous assignee and customer in trash when the task is reassigned", async () => {
  await isolated(Participant, async (db) => {
    const participants = new ParticipantRepository(
      new ParticipantConfiguration(),
    );
    const task = randomUUID();
    const agent = randomUUID();
    const oldCustomer = randomUUID();
    const customer = randomUUID();
    await participants.switchAssignee(task, agent);
    await participants.assign(task, "customer", oldCustomer);
    const previous = await db.select().from(Participant);
    for (const entry of previous) {
      await participants.delete({ id: entry.id });
    }
    await participants.linkParticipants(task, [agent]);
    await participants.switchAssignee(task, agent);
    await participants.assign(task, "customer", customer);
    const rows = await db.select().from(Participant);
    const active = rows.filter((row) => !row.deletedAt);
    expect(active).toHaveLength(2);
    expect(active).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ subjectId: agent, variant: "active" }),
        expect.objectContaining({ subjectId: customer, variant: "customer" }),
      ]),
    );
    await participants.assign(task, "customer", null);
    const remaining = await db.select().from(Participant);
    expect(
      remaining
        .filter((row) => row.deletedAt)
        .map((row) => row.subjectId)
        .sort(),
    ).toEqual([agent, oldCustomer].sort());
  });
});

it.each<[string, PgTable, string, string, string | null]>([
  ["primary task funnel", TaskFunnel, "taskId", "funnelId", "primary"],
  ["offer funnel", OfferFunnel, "offerId", "funnelId", null],
  [
    "fulfiller",
    OfferLink,
    "sourceStoresToProductsId",
    "targetStoresToProductsId",
    "fulfilled-by",
  ],
  [
    "default wallet",
    SubjectWallet,
    "subjectId",
    "billingModuleWalletId",
    "default",
  ],
  ["cover", ChatFile, "chatId", "fileStorageModuleFileId", "cover"],
  ["default thread", ChatThread, "chatId", "threadId", "default"],
])(
  "permits one replacement for the archived %s",
  async (_, table, parent, target, variant) => {
    await isolated(table, async (db) => {
      const id = randomUUID();
      const assignment = () => ({
        [parent]: id,
        [target]: randomUUID(),
        ...(variant && { variant }),
      });
      await db.insert(table).values({ ...assignment(), deletedAt: new Date() });
      const replacement = assignment();
      await db.insert(table).values(replacement);
      await db.insert(table).values(assignment()).onConflictDoNothing();
      expect(
        await db.select().from(table).where(activeRecord(table)),
      ).toMatchObject([replacement]);
    });
  },
);

it.each<[string, PgTable, string, string, string]>([
  [
    "product owners",
    SubjectProduct,
    "ecommerceModuleProductId",
    "subjectId",
    "owner",
  ],
  [
    "store owners",
    SubjectStore,
    "ecommerceModuleStoreId",
    "subjectId",
    "owner",
  ],
  [
    "stores for one owner",
    SubjectStore,
    "subjectId",
    "ecommerceModuleStoreId",
    "owner",
  ],
  [
    "stores for one assistant",
    SubjectStore,
    "subjectId",
    "ecommerceModuleStoreId",
    "assistant",
  ],
  ["chat owners", SubjectChat, "socialModuleChatId", "subjectId", "owner"],
])(
  "keeps both %s active after restoring either link",
  async (_, table, parent, target, variant) => {
    await isolated(table, async (db) => {
      const id = randomUUID();
      const first = {
        id: randomUUID(),
        [parent]: id,
        [target]: randomUUID(),
        variant,
      };
      const second = {
        id: randomUUID(),
        [parent]: id,
        [target]: randomUUID(),
        variant,
      };
      await db.insert(table).values({ ...first, deletedAt: new Date() });
      await db.insert(table).values(second);
      await db
        .update(table)
        .set({ deletedAt: null })
        .where(sql`id = ${first.id}`);
      const rows = await db.select().from(table).where(activeRecord(table));
      expect(rows).toHaveLength(2);
      expect(rows).toEqual(
        expect.arrayContaining([
          expect.objectContaining(first),
          expect.objectContaining(second),
        ]),
      );
    });
  },
);
