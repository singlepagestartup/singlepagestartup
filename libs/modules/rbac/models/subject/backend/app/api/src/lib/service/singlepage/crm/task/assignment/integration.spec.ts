/**
 * BDD Suite: assigning a conversation in the CRM workspace
 * Given a store task with a linked chat
 * When a manager assigns an employee for the first time or hands work back
 * Then the conversation belongs to the selected employee and a retry queues no extra response.
 */
import { randomUUID } from "node:crypto";
import { createService as createStoreFunnels } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/backend/app/api/src/lib/bootstrap";
import { criteria } from "../../../ecommerce/customer-work/utils";
import {
  createAppAssembly,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { KV_PROVIDER } from "@sps/shared-utils";
import { Provider as KvProvider } from "@sps/providers-kv";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

it.each(["unassigned", "manager"] as const)(
  "assigns a task (%s) and resumes only a manager handover",
  async (mode) => {
    const assembly = createAppAssembly();
    const subject = configureSubjectRecordAccess(assembly);
    const { crm, social, ecommerce } = subject.modules;
    const wakes: string[] = [];
    subject.configureCustomerWorkWakeup((taskId) => {
      wakes.push(taskId);
    });
    const rollback = new Error("Discard assignment");
    try {
      await getDrizzle({}).transaction((tx) =>
        withConsistencyDatabase(tx, async () => {
          const store = await ecommerce.store.create({ data: {} });
          const manager = await subject.create({ data: {} });
          const buyer = await subject.create({ data: {} });
          const employee = await subject.create({ data: { variant: "agent" } });
          const chat = await social.chat.create({
            data: { variant: "customer-work" },
          });
          const thread = await social.thread.create({ data: {} });
          await social.chatsToThreads.create({
            data: { chatId: chat.id, threadId: thread.id },
          });
          for (const [person, role, variant] of [
            [manager, "crm-manager", "default"],
            [employee, "crm-agent", "artificial-intelligence"],
          ] as const) {
            await subject.module.subjectsToEcommerceModuleStores.create({
              data: {
                subjectId: person.id,
                ecommerceModuleStoreId: store.id,
                variant: role,
              },
            });
            const profile = await social.profile.create({ data: { variant } });
            await subject.module.subjectsToSocialModuleProfiles.create({
              data: {
                subjectId: person.id,
                socialModuleProfileId: profile.id,
                variant: "default",
              },
            });
            await social.profilesToChats.create({
              data: { profileId: profile.id, chatId: chat.id },
            });
          }
          const funnel = await createStoreFunnels(assembly).save({
            storeId: store.id,
            kind: "consultation",
            name: "Questions",
            operationKey: randomUUID(),
            definition: {
              initialStageId: "work",
              stages: [{ id: "work", name: "Work", actions: [] }],
            },
          });
          const task = await crm.task.open({
            storeId: store.id,
            funnelId: funnel.id,
            actorId: buyer.id,
            customerId: buyer.id,
            operationKey: "store-test:" + randomUUID(),
          });
          const scope = { storeId: store.id, taskId: task.id };
          await social.threadsToCrmModuleTasks.create({
            data: { threadId: thread.id, crmModuleTaskId: task.id },
          });
          expect(task.assigneeId).toBeNull();
          const before =
            mode === "manager"
              ? await crm.task.assign({
                  ...scope,
                  actorId: manager.id,
                  assigneeId: manager.id,
                  assigneeKind: "human",
                  expectedRevision: task.revision,
                  operationKey: randomUUID(),
                })
              : task;
          const command = {
            kind: "assign" as const,
            assignment: {
              ...scope,
              assigneeId: employee.id,
              expectedRevision: before.revision,
              operationKey: randomUUID(),
            },
          };
          const submit = () =>
            subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate.execute(
              manager.id,
              command.assignment,
            );
          const result = await submit();
          expect(result).toMatchObject({
            kind: "assign",
            data: { id: task.id, assigneeId: employee.id, assigneeKind: "ai" },
          });
          const saved = await crm.task.get(scope);
          expect(saved).toMatchObject({
            assigneeId: employee.id,
            assigneeKind: "ai",
            assignmentRevision: before.assignmentRevision + 1,
          });
          await expect(
            subject.customerWork.workspaceChannel(saved),
          ).resolves.toMatchObject({ chatId: chat.id, threadId: thread.id });
          const membership =
            await subject.module.subjectsToSocialModuleProfiles.find(
              criteria({ subjectId: employee.id }),
            );
          await expect(
            social.profilesToChats.find(
              criteria({
                chatId: chat.id,
                profileId: membership[0].socialModuleProfileId,
              }),
            ),
          ).resolves.toHaveLength(1);
          await submit();
          await expect(crm.task.get(scope)).resolves.toMatchObject({
            revision: saved.revision,
            assignmentRevision: saved.assignmentRevision,
          });
          const replies = await crm.tasksToStages.findEvents(
            criteria({
              taskId: task.id,
              kind: "customer-work-resumed",
              pending: true,
            }),
          );
          expect(replies).toHaveLength(mode === "manager" ? 1 : 0);
          expect(wakes).toEqual(mode === "manager" ? [task.id] : []);
          throw rollback;
        }),
      );
    } catch (error) {
      if (error !== rollback) throw error;
    }
  },
);
