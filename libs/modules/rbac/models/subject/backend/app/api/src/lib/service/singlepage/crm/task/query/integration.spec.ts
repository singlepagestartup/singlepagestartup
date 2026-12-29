/**
 * BDD Suite: Task search and workspace pagination
 * Given stored tasks with customers, assignees and different states
 * When a manager filters tasks or opens the next page
 * Then each matching task appears once and incomplete rows stay out of the workspace.
 */
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import {
  createAppAssembly,
  consistencyContext,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER } from "@sps/shared-utils";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { Table as SubjectTask } from "@sps/rbac/relations/subjects-to-crm-module-tasks/backend/repository/database";
import { createService as createCrmTask } from "@sps/crm/models/task/backend/app/api/src/lib/bootstrap";
import { createService as createStoreFunnels } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/backend/app/api/src/lib/bootstrap";
import { configureSubjectRecordAccess } from "../../../../../bootstrap";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) {
    kv.client.disconnect();
  }
});

async function taskFixture() {
  const assembly = createAppAssembly();
  const subject = configureSubjectRecordAccess(assembly);
  const tasks = subject.modules.crm.task;
  const store = await subject.modules.ecommerce.store.create({ data: {} });
  const createPerson = (variant = "default") =>
    subject.create({ data: { variant } });
  const manager = await createPerson();
  await subject.module.subjectsToEcommerceModuleStores.create({
    data: {
      subjectId: manager.id,
      ecommerceModuleStoreId: store.id,
      variant: "crm-manager",
    },
  });
  const funnel = await createStoreFunnels(assembly).save({
    storeId: store.id,
    kind: "consultation",
    name: "Consultation",
    operationKey: randomUUID(),
    definition: {
      initialStageId: "waiting",
      stages: [
        {
          id: "waiting",
          name: "Awaiting reply",
          waiting: {
            expectedEvent: "message",
            deadlineSeconds: 600,
            reminderSeconds: [60],
            completionEvidence: ["manual"],
          },
          actions: [
            {
              id: "reply",
              name: "Resolve on reply",
              actors: ["ai"],
              evidence: ["message"],
              outcome: "completed",
            },
          ],
        },
      ],
    },
  });
  const open = (customerId: string) =>
    tasks.open({
      storeId: store.id,
      funnelId: funnel.id,
      customerId,
      actorId: customerId,
      operationKey: randomUUID(),
    });
  return { subject, tasks, store, manager, createPerson, open };
}

async function withTaskFixture(
  exercise: (fixture: Awaited<ReturnType<typeof taskFixture>>) => Promise<void>,
) {
  const rollback = new Error("Rollback task query fixture");
  try {
    await withConsistencyTransaction(getDrizzle({}), async () => {
      await exercise(await taskFixture());
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
    return;
  }
  throw new Error("Task query fixture unexpectedly committed");
}

it("keeps workspace pages full when a historical task loses its customer", async () => {
  await withTaskFixture(
    async ({ subject, tasks, store, manager, createPerson, open }) => {
      const customer = await createPerson();
      await open(customer.id);
      await open(customer.id);
      await open(customer.id);
      const input = { storeId: store.id, limit: 1 };
      const original =
        await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFind.execute(
          manager.id,
          {
            ...input,
            limit: 3,
          },
        );
      expect(original.items).toHaveLength(3);
      const [incomplete, firstComplete, secondComplete] = original.items;

      const tx = consistencyContext.getStore()!.database!;
      await tx
        .delete(SubjectTask)
        .where(
          and(
            eq(SubjectTask.crmModuleTaskId, incomplete.id),
            eq(SubjectTask.variant, "customer"),
          ),
        );
      const adminRecords = await createCrmTask(createAppAssembly()).find({
        params: {
          filters: {
            and: [{ column: "id", method: "eq", value: incomplete.id }],
          },
        },
      });
      expect(adminRecords).toEqual([
        expect.objectContaining({
          id: incomplete.id,
          status: incomplete.status,
        }),
      ]);

      const first =
        await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFind.execute(
          manager.id,
          input,
        );
      expect(first.items).toEqual([firstComplete]);
      expect(first.nextCursor).toEqual(expect.any(String));
      const second =
        await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFind.execute(
          manager.id,
          {
            ...input,
            cursor: first.nextCursor!,
          },
        );
      expect(second).toEqual({ items: [secondComplete], nextCursor: null });
    },
  );
});

it("combines customer and assignee matches before selecting a page or count", async () => {
  await withTaskFixture(
    async ({ tasks, manager, store, createPerson, open }) => {
      const customer = await createPerson();
      const assignToManager = async (customerId: string) => {
        const task = await open(customerId);
        return tasks.assign({
          storeId: store.id,
          taskId: task.id,
          actorId: manager.id,
          operationKey: randomUUID(),
          expectedRevision: task.revision,
          assigneeId: manager.id,
          assigneeKind: "human",
        });
      };
      const byCustomer = await open(manager.id);
      const byAssignee = await assignToManager(customer.id);
      const both = await assignToManager(manager.id);
      await open(customer.id);
      const closed = await open(manager.id);
      await tasks.close({
        storeId: store.id,
        taskId: closed.id,
        actorId: manager.id,
        operationKey: randomUUID(),
        expectedRevision: closed.revision,
        reason: "Question resolved",
      });

      const params = {
        filters: {
          and: [{ column: "status", method: "eq" as const, value: "waiting" }],
          or: [
            { column: "customerId", method: "eq" as const, value: manager.id },
            { column: "assigneeId", method: "eq" as const, value: manager.id },
          ],
        },
        orderBy: { and: [{ column: "id", method: "asc" as const }] },
        limit: 2,
      };
      const first = await tasks.find({ params });
      const next = { ...params, offset: 2 };
      const last = await tasks.find({ params: next });
      expect(first).toHaveLength(2);
      expect(last).toHaveLength(1);
      expect([...first, ...last].map(({ id }) => id)).toEqual(
        [byCustomer.id, byAssignee.id, both.id].sort(),
      );
      await expect(tasks.count({ params: next })).resolves.toBe(3);
    },
  );
});

it("combines a task ID with tasks for the customer sharing that UUID", async () => {
  await withTaskFixture(async ({ tasks, createPerson, open }) => {
    const other = await createPerson();
    const named = await open(other.id);
    // The OR filter searches for one UUID across several columns.
    const tx = consistencyContext.getStore()!.database!;
    const [buyer] = await tx
      .insert(Subject)
      .values({ id: named.id })
      .returning();
    const own = await open(buyer.id);
    await open(other.id);

    const search = (customerId: string) => ({
      filters: {
        and: [],
        or: [
          { column: "id", method: "eq" as const, value: named.id },
          { column: "customerId", method: "eq" as const, value: customerId },
        ],
      },
    });
    const params = search(buyer.id);
    const page = await tasks.find({ params });
    expect(page.map((task) => task.id).sort()).toEqual(
      [own.id, named.id].sort(),
    );
    await expect(tasks.count({ params })).resolves.toBe(2);

    await expect(tasks.find({ params: search(other.id) })).rejects.toThrow(
      "requires the same UUID",
    );
  });
});
