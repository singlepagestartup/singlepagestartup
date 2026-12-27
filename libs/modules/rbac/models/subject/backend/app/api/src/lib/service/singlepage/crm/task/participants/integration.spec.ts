/**
 * BDD Suite: Participants of an individual service task.
 * Given an open customer task with its assigned agent.
 * When the agent returns from the trash or a manager takes over the task.
 * Then readers see the current participants without replacing their links.
 */
import { observeRead } from "../../../../../../../../../../../../../../../tools/testing/consistency-read";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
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

it("keeps the owner and service agent relation IDs through a handover and retry", async () => {
  const rollback = new Error("Rollback task participant fixture");
  let taskId = "";
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const tx = consistencyContext.getStore()!.database!;
      const assembly = createAppAssembly();
      const subject = configureSubjectRecordAccess(assembly);
      const tasks = subject.modules.crm.task;
      const store = await subject.modules.ecommerce.store.create({ data: {} });
      const createPerson = (variant: string) =>
        subject.create({ data: { variant } });
      const owner = await createPerson("default");
      const buyer = await createPerson("default");
      const manager = await createPerson("default");
      const agent = await createPerson("agent");
      const grants = subject.module.subjectsToEcommerceModuleStores;
      await grants.create({
        data: {
          subjectId: manager.id,
          ecommerceModuleStoreId: store.id,
          variant: "crm-manager",
        },
      });
      const funnel = await createStoreFunnels(assembly).save({
        storeId: store.id,
        kind: "individual-service",
        name: "Service",
        operationKey: randomUUID(),
        definition: {
          initialStageId: "work",
          stages: [
            {
              id: "work",
              name: "Work",
              actions: [],
              defaultAssigneeSubjectId: agent.id,
            },
          ],
        },
      });
      const open = (customerId: string) => ({
        storeId: store.id,
        funnelId: funnel.id,
        customerId,
        actorId: customerId,
        operationKey: randomUUID(),
      });
      const participants = (id: string) =>
        tx
          .select()
          .from(SubjectTask)
          .where(eq(SubjectTask.crmModuleTaskId, id));
      const withoutOwner = await tasks.open(open(buyer.id));
      expect(
        (await participants(withoutOwner.id))
          .map((row) => row.subjectId)
          .sort(),
      ).toEqual([agent.id, buyer.id].sort());

      // Restoring an agent changes the joined result without touching the task links.
      const assignments = subject.module.subjectsToCrmModuleTasks;
      const readAgent = async () =>
        (await assignments.getForTasks([withoutOwner.id])).get(withoutOwner.id)
          ?.assignedAgentId;
      await tx
        .update(Subject)
        .set({ deletedAt: new Date() })
        .where(eq(Subject.id, agent.id));
      const hidden = await observeRead(tx, readAgent);
      expect(hidden.value).toBeNull();
      await tx
        .update(Subject)
        .set({ updatedAt: new Date() })
        .where(eq(Subject.id, manager.id));
      expect(await hidden.stale()).toBe(false);
      await tx
        .update(Subject)
        .set({ deletedAt: null })
        .where(eq(Subject.id, agent.id));
      expect(await hidden.stale()).toBe(true);
      expect(await readAgent()).toBe(agent.id);

      const openedByManager = await tasks.open({
        ...open(buyer.id),
        actorId: manager.id,
      });
      expect(
        (await participants(openedByManager.id))
          .filter((row) => row.subjectId === manager.id)
          .map((row) => row.variant)
          .sort(),
      ).toEqual(["default", "opened-by"]);
      const readOwner = () => subject.crmWorkspace.humanStoreOwnerIds(store.id);
      const vacant = await observeRead(tx, readOwner);
      expect(vacant.value).toEqual([]);
      const unrelated = await createPerson("default");
      expect(await vacant.stale()).toBe(false);
      const openedByOther = await tasks.open({
        ...open(buyer.id),
        actorId: unrelated.id,
      });
      expect(
        (await participants(openedByOther.id))
          .filter((row) => row.subjectId === unrelated.id)
          .map((row) => row.variant),
      ).toEqual(["opened-by"]);

      await grants.create({
        data: {
          subjectId: owner.id,
          ecommerceModuleStoreId: store.id,
          variant: "owner",
        },
      });
      expect(await vacant.stale()).toBe(true);
      expect(await readOwner()).toEqual([owner.id]);
      const selfPurchase = await tasks.open(open(owner.id));
      expect(
        (await participants(selfPurchase.id))
          .filter((row) => row.subjectId === owner.id)
          .map((row) => row.variant)
          .sort(),
      ).toEqual(["customer", "default"]);
      const takeover = (id: string, revision: number) => ({
        storeId: store.id,
        taskId: id,
        operationKey: randomUUID(),
        expectedRevision: revision,
        actorId: owner.id,
        assigneeId: owner.id,
        assigneeKind: "human" as const,
      });
      await expect(
        tasks.assign(takeover(selfPurchase.id, selfPurchase.revision)),
      ).rejects.toThrow("Only a store administrator");

      await grants.create({
        data: {
          subjectId: manager.id,
          ecommerceModuleStoreId: store.id,
          variant: "owner",
        },
      });
      expect(await readOwner()).toEqual([owner.id, manager.id].sort());
      const opening = open(buyer.id);
      const task = await tasks.open(opening);
      taskId = task.id;
      expect((await tasks.open(opening)).id).toBe(taskId);
      const initial = await participants(taskId);
      expect(initial).toHaveLength(4);
      expect(initial).toContainEqual(
        expect.objectContaining({ subjectId: manager.id, variant: "default" }),
      );
      const agentLink = initial.find(
        (row) => row.subjectId === agent.id && row.variant === "default",
      );
      const ownerLink = initial.find(
        (row) => row.subjectId === owner.id && row.variant === "default",
      );
      expect(agentLink).toBeDefined();
      expect(ownerLink).toBeDefined();
      const start = {
        ...takeover(taskId, task.revision),
        assigneeId: agent.id,
        assigneeKind: "ai" as const,
      };
      const active = await tasks.assign(start);
      expect(active).toMatchObject({
        assigneeId: agent.id,
        assignedAgentId: agent.id,
      });
      const switchToOwner = takeover(taskId, active.revision);
      const manual = await tasks.assign(switchToOwner);
      expect(manual).toMatchObject({
        assigneeId: owner.id,
        assignedAgentId: agent.id,
      });
      expect((await tasks.assign(switchToOwner)).revision).toBe(
        manual.revision,
      );
      const manualLinks = await participants(taskId);
      expect(manualLinks).toHaveLength(4);
      expect(manualLinks).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: ownerLink!.id,
            subjectId: owner.id,
            variant: "active",
          }),
          expect.objectContaining({
            id: agentLink!.id,
            subjectId: agent.id,
            variant: "default",
          }),
        ]),
      );
      expect(
        await subject.workspaceRead.workspaceStaffTaskIds(owner.id),
      ).toContain(taskId);
      await tasks.assign({
        ...start,
        expectedRevision: manual.revision,
        operationKey: randomUUID(),
      });
      expect(
        await subject.workspaceRead.workspaceStaffTaskIds(owner.id),
      ).not.toContain(taskId);
      const restored = await participants(taskId);
      expect(restored).toHaveLength(4);
      expect(restored).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: ownerLink!.id,
            subjectId: owner.id,
            variant: "default",
          }),
          expect.objectContaining({
            id: agentLink!.id,
            subjectId: agent.id,
            variant: "active",
          }),
        ]),
      );
      throw rollback;
    }),
  ).rejects.toBe(rollback);
  expect(
    await getDrizzle({})
      .select({ id: SubjectTask.id })
      .from(SubjectTask)
      .where(eq(SubjectTask.crmModuleTaskId, taskId)),
  ).toEqual([]);
});
