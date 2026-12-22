/**
 * BDD Suite: employee replies and delivery retries
 * Given an employee action for a pending request
 * When the worker retries a failure notice or asks for clarification
 * Then the customer receives one message and an earlier preview does not trigger a payment prompt.
 */
import { randomUUID } from "node:crypto";
import { createService as createStoreFunnels } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/backend/app/api/src/lib/bootstrap";
import { Service as CustomerDelivery } from "../delivery";
import { criteria } from "../utils";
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

import { Service } from "../index";
import type { IFunnelStage } from "@sps/crm/models/funnel/sdk/model";
afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

async function conversation() {
  const assembly = createAppAssembly();
  const subject = configureSubjectRecordAccess(assembly);
  const { crm, social, ecommerce } = subject.modules;
  const store = await ecommerce.store.create({ data: {} });
  const buyer = await subject.create({ data: {} });
  const employee = await subject.create({ data: { variant: "agent" } });
  const profile = await social.profile.create({
    data: { variant: "artificial-intelligence" },
  });
  await subject.module.subjectsToSocialModuleProfiles.create({
    data: { subjectId: employee.id, socialModuleProfileId: profile.id },
  });
  const chat = await social.chat.create({
    data: { variant: "customer-work" },
  });
  const thread = await social.thread.create({ data: {} });
  await social.chatsToThreads.create({
    data: { chatId: chat.id, threadId: thread.id },
  });
  const funnel = await createStoreFunnels(assembly).save({
    storeId: store.id,
    kind: "consultation",
    name: "Questions",
    operationKey: randomUUID(),
    definition: {
      initialStageId: "work",
      stages: [{ id: "work", name: "Бриф", actions: [] }],
    },
  });
  const opened = await crm.task.open({
    storeId: store.id,
    funnelId: funnel.id,
    actorId: buyer.id,
    customerId: buyer.id,
    operationKey: randomUUID(),
  });
  const scope = { storeId: store.id, taskId: opened.id };
  const task = await crm.task.assign({
    ...scope,
    actorId: buyer.id,
    assigneeId: employee.id,
    assigneeKind: "ai",
    expectedRevision: opened.revision,
    operationKey: randomUUID(),
  });
  await social.chatsToCrmModuleTasks.create({
    data: { chatId: chat.id, crmModuleTaskId: task.id },
  });
  const { event } = await crm.task.resumeCustomerWork({
    ...scope,
    actorId: buyer.id,
    assigneeId: employee.id,
    expectedAssignmentRevision: task.assignmentRevision,
    expectedRevision: task.revision,
    operationKey: "resume-work:" + task.assignmentRevision,
  });
  return {
    subject,
    crm,
    social,
    scope,
    task,
    event,
    thread,
    profile,
    chat,
    employee,
    store,
  };
}
async function scenario(
  run: (f: Awaited<ReturnType<typeof conversation>>) => Promise<void>,
) {
  const rollback = new Error("Discard conversation");
  try {
    await getDrizzle({}).transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        await run(await conversation());
        throw rollback;
      }),
    );
  } catch (error) {
    if (error !== rollback) throw error;
  } finally {
    jest.restoreAllMocks();
  }
}
it("rolls back a failed notification and completes the same reply once after recovery", () =>
  scenario(async ({ subject, social, crm, event, thread, chat, profile }) => {
    const outbox: string[] = [];
    jest
      .spyOn(CustomerDelivery.prototype, "queue")
      .mockImplementation(async ({ message }) => {
        outbox.push(message.id);
      })
      .mockRejectedValueOnce(new Error("queue offline"));
    const action = await social.action.create({
      data: {
        variant: "ai-execution",
        payload: {
          version: 1,
          phase: "reply_generation",
          status: "running",
          runId: "reply:" + event.id,
          startedAt: new Date().toISOString(),
          steps: [],
          replySocialProfileId: profile.id,
        },
      },
    });
    const actionId = action.id;
    await social.chatsToActions.create({
      data: { chatId: chat.id, actionId },
    });
    await social.threadsToActions.create({
      data: { threadId: thread.id, actionId },
    });
    await social.profilesToActions.create({
      data: { profileId: profile.id, actionId },
    });
    await crm.tasksToStages.linkReplyAction(event.id, actionId);
    const finish = () =>
      subject.customerWork.ack({ eventId: event.id, failed: true });
    const pending = async () =>
      (await crm.tasksToStages.findByIdEvent({ id: event.id }))?.pending;
    const notices = () =>
      social.threadsToMessages.find(criteria({ threadId: thread.id }));
    await expect(finish()).rejects.toThrow("queue offline");
    await expect(pending()).resolves.toBe(true);
    await expect(
      social.action.findById({ id: actionId }),
    ).resolves.toMatchObject({ payload: { status: "running" } });
    await expect(notices()).resolves.toEqual([]);
    expect(outbox).toEqual([]);

    await finish();
    await finish();
    await expect(pending()).resolves.toBe(false);
    expect(await social.action.findById({ id: actionId })).toBeFalsy();
    const saved = await notices();
    expect(saved).toHaveLength(1);
    expect(outbox).toEqual([saved[0].messageId]);
    const notice = await social.message.findById({
      id: saved[0].messageId,
    });
    expect(notice?.metadata).toMatchObject({
      customerWorkReplyFailure: "prepare",
    });
  }));
it.each([
  ["execution", true],
  ["attempt", true],
  ["execution", false],
  ["attempt", false],
] as const)(
  "reuses a saved %s reply, including a retry with a separate execution ID (%s)",
  (prefix, hasExecution) =>
    scenario(
      async ({ subject, social, thread, event, employee, scope, task }) => {
        const executionId = hasExecution ? randomUUID() : undefined;
        const key = prefix + ":" + (executionId ?? event.id);
        const save = async (workReplyKey: string) => {
          const message = await social.message.createWorkMessage({
            description: "Previously delivered",
          });
          await social.message.bindWorkReply(message.id, workReplyKey);
          await social.threadsToMessages.create({
            data: { messageId: message.id, threadId: thread.id },
          });
          return message.id;
        };
        const unrelated = await save(
          prefix + ":" + (hasExecution ? event.id : randomUUID()),
        );
        const expected = await save(key);
        const queued: string[] = [];
        jest
          .spyOn(CustomerDelivery.prototype, "queue")
          .mockImplementation(async ({ message }) => {
            queued.push(message.id);
          });
        const request = {
          ...scope,
          executionId,
          eventId: event.id,
          assigneeId: employee.id,
          assignmentRevision: task.assignmentRevision,
          text: "Do not repeat this reply",
        };
        await expect(
          subject.customerWork.deliverReply(request),
        ).resolves.toEqual({ messageId: expected, queuedWork: false });
        const links = await social.threadsToMessages.find(
          criteria({ threadId: thread.id }),
        );
        expect(links.map((link) => link.messageId).sort()).toEqual(
          [unrelated, expected].sort(),
        );
        expect(queued).toEqual([]);
      },
    ),
);

it("saves one clarification, waits for the buyer and leaves the earlier preview out of checkout", () =>
  scenario(async (f: Awaited<ReturnType<typeof conversation>>) => {
    const {
      subject,
      crm,
      social,
      scope,
      task,
      event,
      thread,
      profile,
      chat,
      employee,
      store,
    } = f;
    await subject.module.subjectsToEcommerceModuleStores.create({
      data: {
        subjectId: employee.id,
        ecommerceModuleStoreId: store.id,
        variant: "crm-agent",
      },
    });
    await social.profilesToChats.create({
      data: { profileId: profile.id, chatId: chat.id },
    });
    const [currency] = await subject.modules.billing.currency.find(
      criteria({ slug: "rub" }),
    );
    const previousFile = randomUUID();
    const preview = {
      orderId: randomUUID(),
      storeId: store.id,
      taskId: task.id,
      customerId: task.customerId,
      state: "awaiting-payment",
      kind: "individual-service",
      paymentMode: "fixed",
      resultInvoice: { id: randomUUID() },
      workPricing: {
        mode: "fixed-result",
        currencyId: currency.id,
        price: "5",
      },
      files: [{ id: previousFile }],
    };
    const stage: IFunnelStage = {
      id: task.stageId,
      name: "Draft",
      instruction: "Confirm the required format with the buyer.",
      output: "image",
      invoiceAfterResult: true,
      waiting: {
        expectedEvent: "message",
        reminderSeconds: [],
        completionEvidence: [],
      },
      actions: [],
    };
    const snapshot = { ...task, orderId: preview.orderId };
    const payments: unknown[] = [];
    // Supply the earlier preview at the order boundary. Delivery, chat, stage and retry state use the database.
    const service = new Service({
      module: subject.module,
      modules: {
        social,
        billing: subject.modules.billing,
        crm: {
          tasksToStages: crm.tasksToStages,
          task: {
            withWork: async (
              _input: unknown,
              run: (work: unknown) => Promise<unknown>,
            ) => run({ task: snapshot, stage, isServiceOrder: true }),
            waitForCustomer: crm.task.waitForCustomer.bind(crm.task),
            findById: crm.task.findById.bind(crm.task),
          },
        },
        ecommerce: {
          order: {
            work: {
              findByOrder: async () => preview,
              withOrderLock: async (_id: string, run: () => Promise<unknown>) =>
                run(),
            },
            repository: {
              patchFulfillment: async (_id: string, patch: unknown) => {
                payments.push(patch);
              },
            },
          },
        },
      },
    } as never);
    const skillSelectionScope = {
      assigneeId: employee.id,
      assignmentRevision: task.assignmentRevision,
      stageId: task.stageId,
      publicationId: task.publicationId,
    };
    const request = {
      ...scope,
      eventId: event.id,
      assigneeId: employee.id,
      assignmentRevision: task.assignmentRevision,
      text: "Какой формат нужен?",
      skillClarification: true as const,
      skillSelectionScope,
    };
    const messages = () =>
      social.threadsToMessages.find(criteria({ threadId: thread.id }));
    for (const patch of [
      { publicationId: randomUUID() },
      { assignmentRevision: task.assignmentRevision - 1 },
    ]) {
      await expect(
        service.deliverReply({
          ...request,
          skillSelectionScope: { ...skillSelectionScope, ...patch },
        }),
      ).rejects.toThrow("task changed");
      await expect(messages()).resolves.toEqual([]);
    }
    const reply = await service.deliverReply(request);
    await expect(service.deliverReply(request)).resolves.toEqual(reply);
    await expect(messages()).resolves.toMatchObject([
      { messageId: reply.messageId },
    ]);
    await expect(
      social.message.findById({ id: reply.messageId }),
    ).resolves.toMatchObject({ description: request.text });
    await expect(crm.task.get(scope)).resolves.toMatchObject({
      status: "waiting",
    });
    expect(payments).toEqual([]);
    await expect(service.beginOrderCheckout(snapshot, stage)).resolves.toBe(
      true,
    );
    expect(payments).toMatchObject([
      { paymentConversation: { fileId: previousFile } },
    ]);
    await expect(messages()).resolves.toHaveLength(2);
  }));
