/**
 * BDD Suite: Store funnel and task visibility.
 * Given deleted CRM records and deleted links next to active work,
 * When an operator opens the first page of a store's funnels,
 * Then the page, task counter and task scopes agree on what is visible.
 */
import { randomUUID } from "node:crypto";
import {
  consistencyContext,
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Table as Store } from "@sps/ecommerce/models/store/backend/repository/database";
import { Table as StoreFunnel } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/backend/repository/database";
import { Table as Funnel } from "@sps/crm/models/funnel/backend/repository/database";
import { Table as FunnelTask } from "@sps/crm/relations/funnels-to-tasks/backend/repository/database";
import { Table as Task } from "@sps/crm/models/task/backend/repository/database";
import { createService } from "../../bootstrap";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
});

it("filters hidden links and endpoints before counting and paginating", async () => {
  const service = createService(createAppAssembly());
  const rollback = new Error("Roll back the store fixture");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const db = consistencyContext.getStore()!.database!;
      const storeId = randomUUID();
      const funnelId = randomUUID();
      const taskId = randomUUID();
      const archivedId = randomUUID();
      const deletedAt = new Date();
      await db.insert(Store).values({ id: storeId, slug: randomUUID() });
      for (const hidden of ["none", "funnel", "link"] as const) {
        const id = hidden === "none" ? funnelId : randomUUID();
        await db.insert(Funnel).values({
          id,
          name: hidden,
          kind: "consultation",
          definition: { initialStageId: "intake" },
          bindings: { formIds: [] },
          updatedAt: hidden === "none" ? new Date(0) : new Date(),
          deletedAt: hidden === "funnel" ? new Date() : null,
        });
        await db.insert(StoreFunnel).values({
          id: hidden === "link" ? archivedId : randomUUID(),
          storeId,
          funnelId: id,
          slug: hidden,
          deletedAt: hidden === "link" ? deletedAt : null,
        });
      }
      for (const hidden of ["none", "task", "link"] as const) {
        const id = hidden === "none" ? taskId : randomUUID();
        await db.insert(Task).values({
          id,
          status: "active",
          stageId: "intake",
          openingKey: randomUUID(),
          openingDigest: randomUUID(),
          deletedAt: hidden === "task" ? new Date() : null,
        });
        await db.insert(FunnelTask).values({
          funnelId,
          taskId: id,
          deletedAt: hidden === "link" ? new Date() : null,
        });
      }
      await expect(service.list({ storeId, limit: 1 })).resolves.toMatchObject({
        items: [{ id: funnelId }],
        nextCursor: null,
        total: 1,
      });
      await expect(service.storeTaskCount(storeId)).resolves.toBe(1);
      await expect(service.taskScopes({ storeId })).resolves.toEqual([
        { storeId, funnelId, taskId },
      ]);
      const version = { id: archivedId, deletedAt: deletedAt.toISOString() };
      await expect(service.restore(version)).rejects.toThrow(
        "retained for linked tasks",
      );
      await expect(
        service.destroy({ ...version, confirm: true }),
      ).rejects.toThrow("retained for linked tasks");
      expect(
        await service.findById({ id: archivedId, params: { deleted: "only" } }),
      ).toMatchObject({ id: archivedId });
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});
