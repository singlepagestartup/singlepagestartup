import { Table as Identity } from "@sps/rbac/models/identity/backend/repository/database";
import { Table as StoreFunnel } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/backend/repository/database";
import { randomUUID } from "node:crypto";
import { removeFixtureWalletPayments } from "../../../../../../../../../../../../../../tools/testing/wallet-payment-fixture";
import { AccountOverview } from "../../../startup/billing/accounts/overview";
import { WorkRate } from "../../../startup/billing/work-rate";
import { inArray, eq, and } from "drizzle-orm";
import type { TTaskEventKind } from "@sps/crm/relations/tasks-to-stages/sdk/model";
import { Service as OrderPayments } from "../../../startup/ecommerce-module/order/id/payment/find";
import { Service as StoreOrderPayments } from "../../../startup/ecommerce-module/store/id/order/id/payment/find";
import { KV_PROVIDER } from "@sps/shared-utils";
import { Provider as KvProvider } from "@sps/providers-kv";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as Wallet } from "@sps/billing/models/wallet/backend/repository/database";
import { Table as Funds } from "@sps/billing/relations/wallets-to-currencies/backend/repository/database";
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
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { Table as Parties } from "@sps/billing/relations/transactions-to-wallets/backend/repository/database";
import { Table as Settlements } from "@sps/billing/relations/transactions-to-transactions/backend/repository/database";
import { Table as Operation } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as Denominations } from "@sps/billing/relations/transactions-to-currencies/backend/repository/database";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { Table as Store } from "@sps/ecommerce/models/store/backend/repository/database";
import { Table as Currency } from "@sps/billing/models/currency/backend/repository/database";

import { Table as FunnelStages } from "@sps/crm/relations/funnels-to-stages/backend/repository/database";
import { Table as Funnel } from "@sps/crm/models/funnel/backend/repository/database";
import { Table as Task } from "@sps/crm/models/task/backend/repository/database";
import { Table as Stage } from "@sps/crm/models/stage/backend/repository/database";
import { Table as FunnelTasks } from "@sps/crm/relations/funnels-to-tasks/backend/repository/database";
import { Table as TaskStages } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
import { Table as WalletOwners } from "@sps/rbac/relations/subjects-to-billing-module-wallets/backend/repository/database";
import { Table as ExecutionTransactions } from "@sps/rbac/relations/executions-to-billing-module-transactions/backend/repository/database";
import { Table as ExecutionStages } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/backend/repository/database";
import { Table as Execution } from "@sps/rbac/models/execution/backend/repository/database";
import { Table as SubjectTransactions } from "@sps/rbac/relations/subjects-to-billing-module-transactions/backend/repository/database";

const service = configureSubjectRecordAccess(createAppAssembly());
const storeId = randomUUID(),
  currencyId = randomUUID(),
  taskId = randomUUID();
const senderId = randomUUID(),
  recipientId = randomUUID(),
  providerSubjectId = randomUUID();
const input = {
  storeId,
  currencyId,
  taskId,
  senderId,
  recipientId,
  actorId: senderId,
  operationKey: "last-balance",
  purpose: "agent-work",
  amount: "40",
  budget: "100",
};

const fixtureTasks: string[] = [];
const fixtureFunnels: string[] = [];
const stageId = randomUUID();
async function createTask(scope: string, id = randomUUID()) {
  const db = consistencyContext.getStore()?.database ?? getDrizzle({});
  const [funnel] = await db
    .insert(Funnel)
    .values({
      name: "Work ledger test",
      kind: "consultation",
      definition: { initialStageId: "work" },
      bindings: { formIds: [] },
    })
    .returning();
  await db
    .insert(StoreFunnel)
    .values({ storeId: scope, funnelId: funnel.id, slug: randomUUID() });
  await db.insert(Task).values({
    id,
    stageId: "work",
    status: "active",
    openingKey: id,
    openingDigest: id,
  });
  await db
    .insert(FunnelTasks)
    .values({ taskId: id, funnelId: funnel.id, variant: "primary" });
  await db.insert(TaskStages).values({
    taskId: id,
    stageId,
    variant: "current",
    kind: "stage-state",
    status: "unknown",
    revision: 0,
    assignmentRevision: 0,
    operationKey: "work",
    operationDigest: "",
    detail: {},
  });
  await createEvent(id, 0, undefined, "opened");
  fixtureTasks.push(id);
  fixtureFunnels.push(funnel.id);
  return id;
}
async function createEvent(
  taskId: string,
  revision: number,
  workRequestEventId?: string,
  kind: TTaskEventKind = workRequestEventId ? "stage-check" : "stage-entry",
) {
  const db = consistencyContext.getStore()?.database ?? getDrizzle({});
  const detail = workRequestEventId ? { workRequestEventId } : {};
  const [event] = await db
    .insert(TaskStages)
    .values({
      taskId,
      stageId,
      status: "active",
      kind,
      variant: "history",
      revision,
      assignmentRevision: 0,
      operationKey: randomUUID(),
      operationDigest: randomUUID(),
      detail,
    })
    .returning();
  return event.id;
}

async function deleteTaskTransactions(taskIds: string[]) {
  const db = getDrizzle({});
  const runs = await db
    .selectDistinct({ id: ExecutionStages.executionId })
    .from(ExecutionStages)
    .innerJoin(
      TaskStages,
      eq(TaskStages.id, ExecutionStages.crmModuleTaskStageId),
    )
    .where(inArray(TaskStages.taskId, taskIds));
  if (!runs.length) {
    return;
  }
  const executionIds = runs.map(({ id }) => id);
  const roots = await db
    .delete(ExecutionTransactions)
    .where(inArray(ExecutionTransactions.executionId, executionIds))
    .returning({ id: ExecutionTransactions.billingModuleTransactionId });
  const ids = roots.map(({ id }) => id);
  if (ids.length) {
    const movements = await db
      .selectDistinct({ id: Settlements.sourceTransactionId })
      .from(Settlements)
      .where(inArray(Settlements.targetTransactionId, ids));
    const allIds = [...new Set([...ids, ...movements.map(({ id }) => id)])];
    await removeFixtureWalletPayments(db, allIds, [currencyId]);
    await db
      .delete(Settlements)
      .where(inArray(Settlements.sourceTransactionId, allIds));
    await db.delete(Operation).where(inArray(Operation.id, allIds));
  }
  await db.delete(Execution).where(inArray(Execution.id, executionIds));
}

type Reservation = Omit<
  Parameters<typeof service.workLedger.reserve>[0],
  "executionId" | "eventId"
> & { eventId?: string };
const executionsByKey = new Map<
  string,
  Promise<{ eventId: string; executionId: string }>
>();

async function addParticipants(
  executionId: string,
  requesterId: string,
  executorId: string,
) {
  await service.workParticipants.create({
    data: {
      executionId,
      subjectId: requesterId,
      variant: "requester",
      origin: true,
    },
  });
  await service.workParticipants.create({
    data: {
      executionId,
      subjectId: executorId,
      variant: "executor",
      origin: true,
    },
  });
}

function fixtureExecutor(terms: Reservation) {
  const id = terms.workFunding?.provider?.subjectId ?? terms.recipientId;
  if (!id) throw new Error("Missing executor for a synthetic reservation");
  return id;
}
const fixtureIdentityIds: string[] = [];
async function fixtureBinding(terms: Reservation) {
  const db = consistencyContext.getStore()?.database ?? getDrizzle({});
  const executorId = fixtureExecutor(terms);
  await db
    .update(Subject)
    .set({ variant: "agent" })
    .where(eq(Subject.id, executorId));
  const links = service.module.subjectsToIdentities;
  let current = await links.providerConnection(executorId);
  if (!current) {
    const identity = await service.module.identity.createOutbound(
      "openai",
      "synthetic-ledger-credential",
    );
    fixtureIdentityIds.push(identity.id);
    await links.createProviderConnection({
      subjectId: executorId,
      identityId: identity.id,
      version: randomUUID(),
      externalAccount: "test",
      label: "Ledger fixture",
    });
    current = await links.providerConnection(executorId);
  }
  if (!current) {
    throw new Error("Missing fixture provider connection");
  }
  const grants = service.module.subjectsToEcommerceModuleStores;
  if (
    !(
      await grants.find({
        params: {
          filters: {
            and: [
              { column: "subjectId", method: "eq", value: executorId },
              {
                column: "ecommerceModuleStoreId",
                method: "eq",
                value: terms.storeId,
              },
              { column: "variant", method: "eq", value: "crm-agent" },
            ],
          },
        },
      })
    ).length
  ) {
    await grants.create({
      data: {
        variant: "crm-agent",
        subjectId: executorId,
        ecommerceModuleStoreId: terms.storeId,
      },
    });
  }
  await service.module.subjectsToCrmModuleTasks.setCustomer(
    terms.taskId,
    terms.actorId,
  );
  await service.module.subjectsToCrmModuleTasks.setAssignee(
    terms.taskId,
    executorId,
  );
  const [task] = await db
    .select({ revision: Task.assignmentRevision })
    .from(Task)
    .where(eq(Task.id, terms.taskId));
  return {
    assignmentRevision: task.revision,
    providerMode: "identity" as const,
    providerConnectionId: current.id,
    providerIdentityId: current.identityId,
    credentialVersion: current.version,
  };
}

async function createFixtureExecution(terms: Reservation) {
  const db = consistencyContext.getStore()?.database ?? getDrizzle({});
  const stage = await service.modules.crm.tasksToStages.stateForTask(
    terms.taskId,
    "work",
  );
  if (!stage) {
    throw new Error("Missing execution fixture stage");
  }
  const [history] = !terms.eventId
    ? await db
        .select({ id: TaskStages.id })
        .from(TaskStages)
        .where(
          and(
            eq(TaskStages.taskId, terms.taskId),
            eq(TaskStages.variant, "history"),
          ),
        )
        .limit(1)
    : [];
  const eventId = terms.eventId ?? history?.id;
  if (!eventId) {
    throw new Error("Missing execution fixture event");
  }
  const [event] = await db
    .select()
    .from(TaskStages)
    .where(eq(TaskStages.id, eventId));
  if (event?.taskId !== terms.taskId) {
    throw new Error("The event must belong to the funded task");
  }
  const binding = await fixtureBinding(terms);
  const [execution] = await db
    .insert(Execution)
    .values({
      ...binding,
      capability: "text",
      currencyId: terms.currencyId,
      provider: "openai",
      externalAccount: "test",
      model: "test",
      maximum: terms.amount,
      state: "dispatching",
      terms: {
        maxInputTokens: 2,
        maxOutputTokens: 2,
        inputUsdPerMillion: "1",
        outputUsdPerMillion: "1",
        workMultiplier: "1",
        version: "test",
      },
      budget: terms.stageId
        ? {
            scope: "stage",
            stageAmount: terms.budget,
            taskAmount: terms.taskBudget,
            runAmount: terms.runBudget,
          }
        : {
            scope: "task",
            taskAmount: terms.budget,
            runAmount: terms.runBudget,
          },
    })
    .returning();
  await service.executionStages.link({
    executionId: execution.id,
    crmModuleTaskStageId: stage.id,
    crmModuleTaskStageEventId: eventId,
  });
  await addParticipants(execution.id, terms.actorId, fixtureExecutor(terms));
  return { eventId, executionId: execution.id };
}

function executionForReservation(terms: Reservation) {
  const key = `${terms.taskId}:${terms.operationKey}`;
  let execution = executionsByKey.get(key);
  if (!execution) {
    execution = createFixtureExecution(terms);
    executionsByKey.set(key, execution);
  }
  return execution;
}

async function reserveExecution(terms: Reservation) {
  const origin = await executionForReservation(terms);
  return service.workLedger.reserve({
    ...terms,
    executionId: origin.executionId,
    eventId: terms.eventId ?? origin.eventId,
  });
}

async function saveHistoricalReservation(
  terms: Reservation,
  mode: "identity" | "server" = "identity",
) {
  const funding = terms.workFunding!;
  const origin = await executionForReservation(terms);
  const db = consistencyContext.getStore()?.database ?? getDrizzle({});
  if (mode === "server") {
    await db
      .update(Execution)
      .set({
        providerMode: "server",
        providerConnectionId: null,
        providerIdentityId: null,
        credentialVersion: null,
      })
      .where(eq(Execution.id, origin.executionId));
  }
  const { billing, ecommerce } = service.modules;
  const receipt = await billing.transaction.createFinancialRecord({
    precision: funding.precision,
    data: {
      kind: "reserve",
      state: "held",
      currencyId: terms.currencyId,
      amount: terms.amount,
      purpose: terms.purpose,
    },
  });
  await billing.transactionsToWallets.attachParticipants(receipt.id, {
    senderWalletId: funding.payerWalletId,
    recipientWalletId: funding.recipientWalletId,
    providerWalletId: funding.provider?.walletId,
  });
  if (funding.orderId) {
    await ecommerce.ordersToBillingModuleTransactions.create({
      data: {
        transactionId: receipt.id,
        orderId: funding.orderId,
        variant: "work-funding",
      },
    });
  }
  if (funding.assignmentId) {
    await ecommerce.storesToBillingModuleWalletsToBillingModuleTransactions.create(
      {
        data: {
          billingModuleTransactionId: receipt.id,
          storesToBillingModuleWalletsId: funding.assignmentId,
          variant: "work-funding",
        },
      },
    );
  }
  await db.insert(ExecutionTransactions).values({
    executionId: origin.executionId,
    billingModuleTransactionId: receipt.id,
    variant: "reservation",
  });
  await service.module.subjectsToBillingModuleTransactions.record({
    storeId: terms.storeId,
    data: {
      subjectId: terms.actorId,
      senderId:
        funding.assignmentId && funding.payer === "store-owner"
          ? null
          : terms.senderId,
      recipientId:
        funding.assignmentId && funding.payer === "customer"
          ? null
          : terms.recipientId,
      providerSubjectId: funding.provider?.subjectId,
      transactionId: receipt.id,
      operationKey: terms.operationKey,
      workFunding: { payer: funding.payer },
    },
  });
  if (mode === "identity") {
    const execution = await service.findWorkExecution(origin.executionId);
    await service.workLedger.changeProviderWork(
      terms.storeId,
      origin.executionId,
      () => ({
        providerMode: "identity",
        connectionId: execution!.providerConnectionId!,
        executorId: execution!.executorId,
        provider: "openai",
        externalAccount: "test",
        model: "test",
        state: "dispatching",
      }),
    );
  }
  return service.workLedger.reservationForExecution(
    terms.storeId,
    origin.executionId,
  );
}

async function recordUsage(executionId: string, usd: string) {
  const execution = await service.findWorkExecution(executionId);
  if (!execution?.providerConnectionId) {
    throw new Error("Missing fixture connection");
  }
  const connectionId = execution.providerConnectionId;
  return service.workLedger.changeProviderWork(storeId, executionId, () => ({
    connectionId,
    executorId: execution.executorId,
    providerMode: "identity",
    providerSettlement: "external",
    provider: execution.provider,
    externalAccount: execution.externalAccount,
    model: execution.model,
    state: "received",
    usd,
  }));
}

async function openTestWallet(subjectId: string, amount?: string) {
  const walletId =
    await service.module.subjectsToBillingModuleWallets.ensureDefaultWallet(
      subjectId,
    );
  const { wallet, walletsToCurrencies } = service.modules.billing;
  await wallet.updateCurrencyPolicy(walletId, "single", [currencyId]);
  if (amount) {
    await walletsToCurrencies.applyDelta(walletId, currencyId, amount);
  }
  return walletId;
}

async function deleteTestSubjects(ids: string[]) {
  const db = getDrizzle({});
  const { role, subjectsToRoles } = service.module;
  const links = await Promise.all(
    ids.map((id) => subjectsToRoles.assignmentsForAccess(id)),
  );
  const personal = await role.personalRoles(
    links.flat().map((row) => row.roleId),
  );
  const wallets = await db
    .select({ id: WalletOwners.billingModuleWalletId })
    .from(WalletOwners)
    .where(inArray(WalletOwners.subjectId, ids));
  await db.delete(WalletOwners).where(inArray(WalletOwners.subjectId, ids));
  await db.delete(Subject).where(inArray(Subject.id, ids));
  if (wallets.length) {
    const walletIds = wallets.map(({ id }) => id);
    await db.delete(Funds).where(inArray(Funds.walletId, walletIds));
    await db.delete(Wallet).where(inArray(Wallet.id, walletIds));
  }
  for (const entry of personal) {
    const retained = await subjectsToRoles.storedAssignments({
      roleId: entry.id,
    });
    await role.removePersonalRole(entry, retained.length > 0);
  }
}

let sharedFixturesExist = false;

async function initializeFixtures() {
  const db = consistencyContext.getStore()?.database ?? getDrizzle({});
  await db.insert(Store).values({ id: storeId });
  await db.insert(Stage).values({
    id: stageId,
    key: "work",
    name: "Work",
    configuration: { instruction: "", actions: [] },
  });
  await createTask(storeId, taskId);
  await db.insert(Currency).values({
    id: currencyId,
    title: "Ledger test dollars",
    slug: randomUUID(),
    symbol: "$",
    minorUnitDigits: 2,
  });
  await db
    .insert(Subject)
    .values([senderId, recipientId, providerSubjectId].map((id) => ({ id })));
  await openTestWallet(senderId, "50");
  await openTestWallet(recipientId);
  await openTestWallet(providerSubjectId);
}

async function ensureSharedFixtures() {
  if (sharedFixturesExist) return;
  await initializeFixtures();
  sharedFixturesExist = true;
}

it("pages through every receipt even when wallet operations share a timestamp", async () => {
  await ensureSharedFixtures();
  const historyStore = randomUUID();
  const db = getDrizzle({});
  await db.insert(Store).values({ id: historyStore });
  const historyTask = await createTask(historyStore);
  try {
    const [stage] = await db
      .select()
      .from(TaskStages)
      .where(eq(TaskStages.taskId, historyTask));
    const receipts = await db
      .insert(Operation)
      .values(
        Array.from({ length: 103 }, () => ({
          amount: "1",
          purpose: "history",
          kind: "transfer" as const,
          state: "posted" as const,
        })),
      )
      .returning({ id: Operation.id });
    await db
      .insert(Denominations)
      .values(receipts.map(({ id }) => ({ transactionId: id, currencyId })));
    const origin = await createFixtureExecution({
      ...input,
      taskId: historyTask,
    });
    await db.insert(ExecutionTransactions).values(
      receipts.map(({ id }) => ({
        billingModuleTransactionId: id,
        executionId: origin.executionId,
        variant: "reservation",
      })),
    );
    await db.insert(ExecutionTransactions).values({
      billingModuleTransactionId: receipts[0].id,
      executionId: origin.executionId,
      variant: "customer-payment",
    });
    await db.insert(SubjectTransactions).values(
      receipts.map(({ id }, i) => ({
        id,
        transactionId: id,
        subjectId: senderId,
        operationKey: String(i),
      })),
    );
    await db.insert(SubjectTransactions).values({
      transactionId: receipts[0].id,
      subjectId: senderId,
      variant: "reference",
      operationKey: "other-role",
    });
    const owners = service.module.subjectsToBillingModuleWallets;
    const senderWalletId = await owners.ensureDefaultWallet(senderId);
    const recipientWalletId = await owners.ensureDefaultWallet(recipientId);
    await db.insert(Parties).values(
      receipts.flatMap((receipt) => [
        {
          transactionId: receipt.id,
          walletId: senderWalletId,
          variant: "sender",
        },
        {
          transactionId: receipt.id,
          walletId: recipientWalletId,
          variant: "recipient",
        },
      ]),
    );
    const ledger = service.module.subjectsToBillingModuleTransactions;
    const first = await ledger.history(historyStore);
    expect(first.items).toHaveLength(100);
    if (!first.nextCursor) throw new Error("Expected a second ledger page");
    const second = await ledger.history(historyStore, first.nextCursor);
    expect(second.items).toHaveLength(3);
    expect(second.nextCursor).toBeNull();
    expect(
      new Set([...first.items, ...second.items].map((row) => row.id)).size,
    ).toBe(103);
    expect((await ledger.history(storeId, first.nextCursor)).items).toEqual([]);
    const afterRepeatedLink = await ledger.history(
      historyStore,
      receipts[0].id,
    );
    expect(afterRepeatedLink.items.map((row) => row.id)).not.toContain(
      receipts[0].id,
    );
    expect(first.items.every((row) => row.currencyId === currencyId)).toBe(
      true,
    );
  } finally {
    await deleteTaskTransactions([historyTask]);
    await db.delete(StoreFunnel).where(eq(StoreFunnel.storeId, historyStore));
    await db.delete(Store).where(eq(Store.id, historyStore));
  }
});
afterAll(async () => {
  if (sharedFixturesExist) {
    const db = getDrizzle({});
    await deleteTaskTransactions(fixtureTasks);
    await deleteTestSubjects([senderId, recipientId, providerSubjectId]);
    await db.delete(Identity).where(inArray(Identity.id, fixtureIdentityIds));
    await db.delete(TaskStages).where(inArray(TaskStages.taskId, fixtureTasks));
    await db
      .delete(FunnelTasks)
      .where(inArray(FunnelTasks.taskId, fixtureTasks));
    await db.delete(Task).where(inArray(Task.id, fixtureTasks));
    await db
      .delete(StoreFunnel)
      .where(inArray(StoreFunnel.funnelId, fixtureFunnels));
    await db.delete(Funnel).where(inArray(Funnel.id, fixtureFunnels));
    await db.delete(Stage).where(eq(Stage.id, stageId));
    await db.delete(Store).where(eq(Store.id, storeId));
    await db.delete(Currency).where(eq(Currency.id, currencyId));
  }
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

const executionBudgets = [
  {
    label: "a stage cap",
    scope: "stage",
    stageAmount: "4",
    taskAmount: "6",
    runAmount: "5",
  },
  {
    label: "stage funding without a cap",
    scope: "stage",
    stageAmount: undefined,
    taskAmount: undefined,
    runAmount: undefined,
  },
  {
    label: "a task cap",
    scope: "task",
    stageAmount: undefined,
    taskAmount: "6",
    runAmount: "5",
  },
] as const;

it.each(executionBudgets)("reads work with $label", async (fixture) => {
  const { scope, stageAmount, taskAmount, runAmount } = fixture;
  const rollback = new Error("Roll back the execution reservation fixture");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const db = consistencyContext.getStore()!.database!;
      if (!sharedFixturesExist) await initializeFixtures();
      const eventId = await createEvent(taskId, 20);
      const stage = await service.modules.crm.tasksToStages.stateForTask(
        taskId,
        "work",
      );
      if (!stage) {
        throw new Error("Expected the fixture's current stage");
      }
      const binding = await fixtureBinding(input);
      const [execution] = await db
        .insert(Execution)
        .values({
          ...binding,
          capability: "text",
          currencyId,
          provider: "openai",
          externalAccount: "test",
          model: "test",
          maximum: "3",
          state: "dispatching",
          terms: {
            maxInputTokens: 2,
            maxOutputTokens: 2,
            inputUsdPerMillion: "1",
            outputUsdPerMillion: "1",
            workMultiplier: "1",
            version: "test",
          },
          budget: { scope, stageAmount, taskAmount, runAmount },
        })
        .returning();
      await service.executionStages.link({
        executionId: execution.id,
        crmModuleTaskStageId: stage.id,
        crmModuleTaskStageEventId: eventId,
      });
      await addParticipants(execution.id, input.actorId, input.recipientId);
      const ledger = service.workLedger;
      const stageKey = scope === "stage" ? "work" : undefined;
      const budget = scope === "stage" ? stageAmount : taskAmount;
      const terms = {
        ...input,
        executionId: execution.id,
        operationKey: `work:${execution.id}`,
        amount: "3",
        budget,
        taskBudget: scope === "stage" ? taskAmount : undefined,
        runBudget: runAmount,
        eventId,
        stageId: stageKey,
      };
      const held = await ledger.reserve(terms);
      expect(await ledger.reserve(terms)).toMatchObject({
        id: held.id,
        taskId,
        eventId,
        stageId: stageKey ?? null,
      });
      expect(held.budget === null ? null : Number(held.budget)).toBe(
        budget === undefined ? null : Number(budget),
      );
      expect(
        await db
          .select({ variant: ExecutionTransactions.variant })
          .from(ExecutionTransactions)
          .where(eq(ExecutionTransactions.billingModuleTransactionId, held.id)),
      ).toEqual([{ variant: "reservation" }]);
      expect(
        await service.module.subjectsToBillingModuleTransactions.budgetCommitted(
          storeId,
          taskId,
          currencyId,
          eventId,
          "work",
        ),
      ).toEqual({ committed: "3", stageCommitted: "3", runCommitted: "3" });
      expect(
        await service.module.subjectsToBillingModuleTransactions.budgetCommitted(
          storeId,
          taskId,
          currencyId,
          eventId,
          "other-stage",
        ),
      ).toEqual({
        committed: "3",
        stageCommitted: scope === "stage" ? "0" : "3",
        runCommitted: "3",
      });
      if (stageAmount) {
        await expect(
          reserveExecution({
            ...terms,
            operationKey: randomUUID(),
            amount: "2",
          }),
        ).rejects.toThrow("Stage spending limit reached");
      }
      await recordUsage(execution.id, "2");
      const [payout] = await ledger.settleByReservationId({
        storeId,
        reservationId: held.id,
        recipientId,
        workAmount: "2",
      });
      expect(payout).toMatchObject({
        taskId,
        reservationId: held.id,
        eventId: null,
      });
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});

it("rejects an absent or conflicting execution and rolls back a partially written reservation", async () => {
  await ensureSharedFixtures();
  const rollback = new Error("Roll back execution reservation checks");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const db = consistencyContext.getStore()!.database!;
      const ledger = service.workLedger;
      const terms = { ...input, operationKey: randomUUID(), amount: "3" };
      const first = await createFixtureExecution(terms);
      const second = await createFixtureExecution(terms);
      const payerWalletId =
        await service.module.subjectsToBillingModuleWallets.ensureDefaultWallet(
          senderId,
        );
      const foreignWalletId =
        await service.module.subjectsToBillingModuleWallets.ensureDefaultWallet(
          providerSubjectId,
        );
      const receipts = () =>
        db
          .select({ id: Denominations.transactionId })
          .from(Denominations)
          .where(eq(Denominations.currencyId, currencyId));
      const before = await receipts();
      const available = () =>
        service.modules.billing.transaction.availableBalance(
          payerWalletId,
          currencyId,
        );
      const initialBalance = await available();
      const boundIdentity =
        await service.module.subjectsToIdentities.providerConnection(
          terms.recipientId,
        );
      await service.module.identity.replaceOutboundCredential(
        boundIdentity!.identityId,
        null,
      );
      await expect(ledger.reserve({ ...terms, ...first })).rejects.toThrow(
        "active provider API key",
      );
      await service.module.identity.replaceOutboundCredential(
        boundIdentity!.identityId,
        "synthetic-ledger-credential",
      );

      const server = await createFixtureExecution(terms);
      await db
        .update(Execution)
        .set({
          providerMode: "server",
          providerConnectionId: null,
          providerIdentityId: null,
        })
        .where(eq(Execution.id, server.executionId));
      await expect(ledger.reserve({ ...terms, ...server })).rejects.toThrow(
        "personal connection",
      );

      await expect(
        ledger.reserve({ ...terms, eventId: first.eventId } as never),
      ).rejects.toThrow("requires its execution");
      await expect(
        ledger.reserve({ ...terms, ...first, executionId: randomUUID() }),
      ).rejects.toThrow("Not found");
      for (const changed of [
        { actorId: recipientId },
        { eventId: randomUUID() },
        { storeId: randomUUID() },
        { taskId: randomUUID() },
      ]) {
        await expect(
          ledger.reserve({ ...terms, ...first, ...changed }),
        ).rejects.toThrow("differs from its execution");
      }
      await expect(
        ledger.reserve({
          ...terms,
          ...first,
          workFunding: {
            payer: "store-owner",
            payerWalletId,
            recipientWalletId: foreignWalletId,
            precision: 2,
          },
        }),
      ).rejects.toThrow("authorized parties");
      expect(await receipts()).toEqual(before);
      expect(await available()).toEqual(initialBalance);
      expect(
        await db
          .select()
          .from(ExecutionTransactions)
          .where(eq(ExecutionTransactions.executionId, first.executionId)),
      ).toEqual([]);
      const held = await ledger.reserve({ ...terms, ...first });
      expect((await ledger.reserve({ ...terms, ...first })).id).toBe(held.id);
      await expect(ledger.reserve({ ...terms, ...second })).rejects.toThrow(
        "different execution",
      );
      await expect(
        ledger.reserve({ ...terms, ...first, operationKey: randomUUID() }),
      ).rejects.toThrow("different execution");
      await expect(
        service.module.subjectsToBillingModuleTransactions.updateProviderWork(
          storeId,
          second.executionId,
          held.id,
          () => {
            throw new Error("Unexpected receipt mutation");
          },
        ),
      ).rejects.toThrow("requires its execution");
      expect(
        (await ledger.reservationById(storeId, held.id)).providerWork,
      ).toBeNull();
      expect(await receipts()).toHaveLength(before.length + 1);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});

it("serializes last-balance reservations, posts each transfer once and releases the unused amount", async () => {
  await ensureSharedFixtures();
  const ledger = service.workLedger;
  const competing = { ...input, operationKey: "second" };
  await executionForReservation(input);
  await executionForReservation(competing);
  const outcomes = await Promise.allSettled([
    reserveExecution(input),
    reserveExecution(competing),
  ]);
  expect(outcomes.filter((row) => row.status === "fulfilled")).toHaveLength(1);
  const winner = outcomes.find((row) => row.status === "fulfilled");
  if (winner?.status !== "fulfilled")
    throw new Error("Expected one reservation");
  const reservationKey = winner.value.operationKey;
  await expect(
    ledger.reservationById(storeId, winner.value.id),
  ).resolves.toMatchObject({ operationKey: reservationKey });
  await expect(
    ledger.reservationById(randomUUID(), winner.value.id),
  ).rejects.toThrow("Not found");

  await recordUsage(winner.value.executionId!, "26");
  const claim = {
    storeId,
    reservationKey,
    recipientId,
    workAmount: "26",
  };
  const [first, retry] = await Promise.all([
    ledger.settle(claim),
    ledger.settleByReservationId({
      storeId,
      reservationId: winner.value.id,
      recipientId,
      workAmount: claim.workAmount,
    }),
  ]);
  expect(first.map((x) => x.id)).toEqual(retry.map((x) => x.id));
  await expect(ledger.reservationById(storeId, first[0].id)).rejects.toThrow(
    "Not found",
  );
  await expect(ledger.settle({ ...claim, workAmount: "25" })).rejects.toThrow(
    "Conflict",
  );
  const owners = service.module.subjectsToBillingModuleWallets;
  const source = await owners.defaultWallet(senderId);
  const destination = await owners.defaultWallet(recipientId);
  const providerWallet = await owners.defaultWallet(providerSubjectId);
  if (!source || !destination || !providerWallet) {
    throw new Error("Expected the fixture wallets before settlement");
  }
  const [owner] = await owners.find({
    params: {
      filters: {
        and: [{ column: "billingModuleWalletId", method: "eq", value: source }],
      },
    },
  });
  await expect(
    owners.update({ id: owner.id, data: { subjectId: providerSubjectId } }),
  ).rejects.toThrow("original owner");
  await expect(owners.delete({ id: owner.id })).rejects.toThrow(
    "retain its owner",
  );
  const records = service.module.subjectsToBillingModuleTransactions;
  await getDrizzle({})
    .insert(Settlements)
    .values([
      {
        sourceTransactionId: first[0].id,
        targetTransactionId: winner.value.id,
        variant: "related",
      },
      {
        sourceTransactionId: first[0].id,
        targetTransactionId: winner.value.id,
        variant: "settlement",
      },
    ]);
  const payouts = await records.forWalletHistory([first[0].id]);
  expect(payouts).toHaveLength(1);
  expect(payouts[0].reservationId).toBe(winner.value.id);
  for (const saved of [
    await records.byKey(storeId, reservationKey),
    (await records.history(storeId)).items.find(
      (row) => row.id === winner.value.id,
    ),
    (await records.forWalletHistory([winner.value.id]))[0],
  ]) {
    expect(saved).toMatchObject({
      id: winner.value.id,
      storeId,
      senderId,
      recipientId,
      senderWalletId: source,
      recipientWalletId: destination,
    });
  }
  expect(source).not.toBe(senderId);
  expect(destination).not.toBe(recipientId);
  const links = await service.modules.billing.transactionsToWallets.find({
    params: {
      filters: {
        and: [{ column: "transactionId", method: "eq", value: first[0].id }],
      },
    },
  });
  expect(links).toHaveLength(2);
  expect(links).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ walletId: source, variant: "sender" }),
      expect.objectContaining({ walletId: destination, variant: "recipient" }),
    ]),
  );
  const balances = service.modules.billing.walletsToCurrencies;
  const totals = await Promise.all(
    [source, destination, providerWallet].map((id) =>
      balances.total(id, currencyId),
    ),
  );
  expect(totals.map(Number)).toEqual([24, 26, 0]);
  const followupTerms = { ...input, operationKey: "followup", amount: "24" };
  const [followup, duplicate] = await Promise.all([
    reserveExecution(followupTerms),
    reserveExecution(followupTerms),
  ]);
  expect(followup.id).toBe(duplicate.id);
  expect(
    (await ledger.releaseByReservationId(storeId, followup.id))?.state,
  ).toBe("released");
});

it("spends the exchanged dollars from the buyer account and credits a separate store account owned by the same subject", async () => {
  await ensureSharedFixtures();
  const rollback = new Error("Roll back the bank and agent settlement");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const { billing, ecommerce } = service.modules;
      const bankStore = await ecommerce.store.create({
        data: { slug: randomUUID() },
      });
      const createCurrency = (symbol: string, minorUnitDigits: number) =>
        billing.currency.create({
          data: { title: symbol, slug: randomUUID(), symbol, minorUnitDigits },
        });
      const usd = await createCurrency("USD", 8);
      const rub = await createCurrency("RUB", 2);
      const createWallet = (ids: string[]) =>
        billing.wallet.create({
          data: {
            currencyMode: ids.length === 1 ? "single" : "multi",
            allowedCurrencyIds: ids,
          },
        });
      const buyer = await createWallet([rub.id, usd.id]);
      const bankWallet = await createWallet([rub.id, usd.id]);
      const storeWallet = await createWallet([usd.id]);
      const agentWallet = await createWallet([usd.id]);
      await service.module.subjectsToBillingModuleWallets.create({
        data: {
          subjectId: providerSubjectId,
          billingModuleWalletId: agentWallet.id,
          variant: "secondary",
        },
      });
      const accounts = ecommerce.storesToBillingModuleWallets;
      for (const wallet of [buyer, storeWallet]) {
        await service.module.subjectsToBillingModuleWallets.create({
          data: {
            subjectId: senderId,
            billingModuleWalletId: wallet.id,
            variant: "secondary",
          },
        });
        await accounts.assign({
          storeId: bankStore.id,
          role: "servicing",
          walletId: wallet.id,
        });
      }
      for (const currency of [rub, usd]) {
        await accounts.assign({
          storeId: bankStore.id,
          role: "bank-settlement",
          walletId: bankWallet.id,
          currencyId: currency.id,
        });
      }
      await accounts.assign({
        storeId: bankStore.id,
        role: "commission",
        currencyId: rub.id,
        walletId: bankWallet.id,
      });
      const product = await ecommerce.product.create({
        data: { kind: "service", type: "one_off", slug: randomUUID() },
      });
      const offer = await ecommerce.storesToProducts.create({
        data: {
          storeId: bankStore.id,
          productId: product.id,
          sku: randomUUID(),
          settings: { standalone: true },
        },
      });
      const fx = ecommerce.storesToProducts.bank;
      await fx.publish({
        offerId: offer.id,
        storeId: bankStore.id,
        baseCurrencyId: usd.id,
        quoteCurrencyId: rub.id,
        ask: "90",
        quoteSeconds: 60,
        fees: [
          {
            kind: "percentage",
            basis: "source",
            payer: "sender",
            value: "1",
            refundable: false,
            recipientStoreId: bankStore.id,
          },
        ],
      });
      const balances = billing.walletsToCurrencies;
      const deposit = {
        walletId: buyer.id,
        currencyId: rub.id,
        amount: "200",
        purpose: "card-deposit",
        operationKey: randomUUID(),
      };
      const credited = await billing.transaction.creditExternal(deposit);
      expect((await billing.transaction.creditExternal(deposit)).id).toBe(
        credited.id,
      );
      await billing.transaction.creditExternal({
        walletId: bankWallet.id,
        currencyId: usd.id,
        amount: "5",
        purpose: "test-bank-reserve",
        operationKey: randomUUID(),
      });
      const revenue = await accounts.assign({
        storeId,
        walletId: storeWallet.id,
        currencyId: usd.id,
        role: "revenue",
      });
      const workFunding = {
        payer: "customer" as const,
        payerWalletId: buyer.id,
        recipientWalletId: storeWallet.id,
        precision: 8,
        assignmentId: revenue.id,
        provider: { subjectId: providerSubjectId, walletId: agentWallet.id },
      };
      const reservation = {
        ...input,
        taskId: await createTask(storeId),
        operationKey: randomUUID(),
        amount: "1.50",
        currencyId: usd.id,
        recipientId: senderId,
        workFunding,
      };
      await expect(reserveExecution(reservation)).rejects.toThrow(
        "differs from its execution",
      );
      const quote = await fx.quote({
        offerId: offer.id,
        storeId: bankStore.id,
        senderWalletId: buyer.id,
        recipientWalletId: buyer.id,
        operationType: "exchange",
        currencyId: rub.id,
        targetCurrencyId: usd.id,
        mode: "credit",
        quantity: "2",
        purpose: "Buy dollars",
      });
      expect(quote).toMatchObject({
        debit: "181.8",
        credit: "2",
        charges: [{ amount: "1.8", currencyId: rub.id }],
      });
      const confirm = {
        quoteId: quote.id,
        senderWalletId: buyer.id,
        operationKey: randomUUID(),
      };
      const exchanged = await fx.confirm(confirm);
      expect((await fx.confirm(confirm)).receipt.id).toBe(exchanged.receipt.id);
      await expect(
        reserveExecution({
          ...reservation,
          workFunding: { ...workFunding, recipientWalletId: buyer.id },
        }),
      ).rejects.toThrow("different wallets");
      const held = await saveHistoricalReservation(reservation, "server");
      expect((await reserveExecution(reservation)).id).toBe(held.id);
      await service.workLedger.changeProviderWork(
        storeId,
        held.executionId!,
        () => ({
          providerMode: "server",
          provider: "openai",
          externalAccount: "fixture",
          model: "fixture",
          state: "received",
          usd: "0.0015",
          basis: "provider",
        }),
      );
      const payment = {
        storeId,
        reservationId: held.id,
        workAmount: WorkRate.workCharge("0.0015", {
          settlementCurrency: "usd",
          workMultiplier: "1",
          workTariff: JSON.stringify({
            currencyId: usd.id,
            settlementCurrency: "usd",
            formula: "provider_usd * (1 + work_markup_percent / 100)",
            inputs: { work_markup_percent: "20" },
          }),
        }).toFixed(),
        providerSubjectId,
        providerAmount: "0.0015",
      };
      await expect(
        service.workLedger.settleByReservationId({
          ...payment,
          providerAmount: "0.0014",
        }),
      ).rejects.toThrow("differs from funded work");
      await expect(
        service.workLedger.settleByReservationId({ ...payment, recipientId }),
      ).rejects.toThrow("differs from funded work");
      const [posted, agentPayout] =
        await service.workLedger.settleByReservationId(payment);
      expect(
        (await service.workLedger.settleByReservationId(payment))[0].id,
      ).toBe(posted.id);
      expect(
        await billing.transaction.availableBalance(buyer.id, usd.id),
      ).toMatchObject({ held: "0", available: "1.9982" });
      expect(await balances.total(storeWallet.id, usd.id)).toBe("0.0003");
      expect(await balances.total(agentWallet.id, usd.id)).toBe("0.0015");
      expect(await balances.total(buyer.id, rub.id)).toBe("18.2");
      expect(await balances.total(bankWallet.id, rub.id)).toBe("181.8");
      expect(await balances.total(bankWallet.id, usd.id)).toBe("3");
      const history = new AccountOverview(service);
      const buyerHistory = await history.history(new Set([buyer.id]));
      expect(
        buyerHistory.items.filter((item) => item.id === credited.id),
      ).toEqual([
        expect.objectContaining({
          kind: "deposit",
          walletIds: [buyer.id],
          movements: [
            { walletId: buyer.id, currencyId: rub.id, amount: "200" },
          ],
        }),
      ]);
      expect(
        buyerHistory.items.find((item) => item.id === posted.id),
      ).toMatchObject({ storeId, workPayer: "customer" });
      const sellerHistory = await history.history(new Set([storeWallet.id]));
      expect(
        sellerHistory.items.find((item) => item.id === agentPayout.id),
      ).toMatchObject({
        workPayer: "store-owner",
        agentSubjectId: providerSubjectId,
      });
      expect(sellerHistory.items.map((item) => item.id)).not.toContain(
        credited.id,
      );
      expect(
        sellerHistory.items.find((item) => item.id === posted.id)?.movements[0],
      ).toMatchObject({ walletId: storeWallet.id, currencyId: usd.id });

      throw rollback;
    }),
  ).rejects.toBe(rollback);
});

it("posts each action against one customer hold and keeps fixed-price expenses separate", async () => {
  const rollback = new Error("Roll back request settlement fixtures");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const db = consistencyContext.getStore()!.database!;
      if (!sharedFixturesExist) await initializeFixtures();
      const { billing, crm, ecommerce } = service.modules;
      const ledger = service.workLedger;
      const currency = await billing.currency.create({
        data: {
          title: "Work integration USD",
          slug: randomUUID(),
          symbol: "$",
          minorUnitDigits: 8,
        },
      });
      const secondExecutorId = randomUUID();
      await db.insert(Subject).values({ id: secondExecutorId });
      const wallet = async (subjectId: string) => {
        const { id } = await billing.wallet.create({
          data: { currencyMode: "single", allowedCurrencyIds: [currency.id] },
        });
        await service.module.subjectsToBillingModuleWallets.create({
          data: {
            subjectId,
            billingModuleWalletId: id,
            variant: "secondary",
          },
        });
        return id;
      };
      const [buyer, merchant, funding, executor, secondExecutor] =
        await Promise.all(
          [
            senderId,
            recipientId,
            recipientId,
            providerSubjectId,
            secondExecutorId,
          ].map(wallet),
        );
      const credit = (walletId: string, amount: string) =>
        billing.transaction.creditExternal({
          walletId,
          amount,
          currencyId: currency.id,
          purpose: "request-settlement-test",
          operationKey: randomUUID(),
        });
      await credit(buyer, "2");
      await credit(funding, "5");
      const [meteredOrder, fixedOrder] = await db
        .insert(Order)
        .values([
          { status: "new", type: "cart" },
          { status: "new", type: "cart" },
        ])
        .returning({ id: Order.id });
      const workTask = await createTask(storeId);
      await service.module.subjectsToCrmModuleTasks.setCustomer(
        workTask,
        senderId,
      );
      await service.module.subjectsToCrmModuleTasks.setAssignee(
        workTask,
        providerSubjectId,
      );
      await db
        .update(Order)
        .set({
          fulfillmentWork: { taskId: workTask } as NonNullable<
            (typeof Order.$inferSelect)["fulfillmentWork"]
          >,
        })
        .where(inArray(Order.id, [meteredOrder.id, fixedOrder.id]));
      const [funnel] = await db
        .select({ id: FunnelTasks.funnelId })
        .from(FunnelTasks)
        .where(eq(FunnelTasks.taskId, workTask));
      await db
        .insert(FunnelStages)
        .values({ funnelId: funnel.id, stageId, position: 0 });
      const queueStageWork = async (id: string) => {
        await crm.tasksToStages.setPending(id, true);
      };
      const eventId = await createEvent(workTask, 1);
      const stageCheckId = await createEvent(workTask, 2, eventId);
      const continuationId = await createEvent(
        workTask,
        3,
        eventId,
        "stage-entry",
      );
      const nextId = await createEvent(workTask, 4);
      await db
        .update(Task)
        .set({
          assigneeKind: "ai",
          assignmentRevision: 1,
          assignmentExpiresAt: new Date(0),
        })
        .where(eq(Task.id, workTask));
      await queueStageWork(eventId);
      const terms = {
        storeId,
        taskId: workTask,
        eventId,
        senderId,
        recipientId,
        actorId: senderId,
        currencyId: currency.id,
        amount: "2",
        workFunding: {
          payer: "customer" as const,
          payerWalletId: buyer,
          recipientWalletId: merchant,
          precision: 8,
          orderId: meteredOrder.id,
        },
      };
      const hold = await ledger.reserveCustomerRequest(terms);
      expect((await ledger.reserveCustomerRequest(terms)).id).toBe(hold.id);
      const completedCheck = await createEvent(workTask, 8, eventId);
      await crm.tasksToStages.setPending(completedCheck, true);
      await service.customerWork.ack({ eventId: completedCheck });
      await service.customerWork.ack({ eventId: completedCheck });
      expect(
        await crm.tasksToStages.findByIdEvent({ id: completedCheck }),
      ).toMatchObject({ pending: false });
      expect((await ledger.reservationById(storeId, hold.id)).state).toBe(
        "held",
      );
      await expect(
        ledger.reserveCustomerRequest({
          ...terms,
          amount: "3",
        }),
      ).rejects.toThrow("different terms");
      const available = () =>
        billing.transaction.availableBalance(buyer, currency.id);
      expect(await available()).toMatchObject({ available: "0", held: "2" });
      const reserve = (
        recipientId: string,
        recipientWalletId: string,
        eventId: string,
        orderId: string,
        requestHoldId?: string,
      ) =>
        reserveExecution({
          storeId,
          taskId: workTask,
          senderId: terms.recipientId,
          recipientId,
          actorId: senderId,
          currencyId: currency.id,
          eventId,
          amount: "0.5",
          operationKey: randomUUID(),
          purpose: "agent-work",
          workFunding: {
            payer: "store-owner",
            actualCost: true,
            payerWalletId: funding,
            recipientWalletId,
            precision: 8,
            orderId,
            ...(requestHoldId && { requestHoldId }),
          },
        });
      const pay = async (reservationId: string, workAmount: string) => {
        const payment = { storeId, reservationId, workAmount };
        const reservation = await ledger.reservationById(
          storeId,
          reservationId,
        );
        await recordUsage(reservation.executionId!, workAmount);
        const [receipt] = await ledger.settleByReservationId(payment);
        expect((await ledger.settleByReservationId(payment))[0].id).toBe(
          receipt.id,
        );
        return receipt;
      };
      const first = await reserve(
        providerSubjectId,
        executor,
        eventId,
        meteredOrder.id,
        hold.id,
      );
      const buyerCharge = async (
        providerReservationId: string,
        amount: string,
      ) =>
        ledger.recordCustomerCharge({
          storeId,
          taskId: workTask,
          executionId: (
            await ledger.reservationById(storeId, providerReservationId)
          ).executionId!,
          customerId: senderId,
          currencyId: currency.id,
          orderId: meteredOrder.id,
          holdId: hold.id,
          providerReservationId,
          amount,
        });
      const paidFirst = await pay(first.id, "0.8");
      const firstCharge = await buyerCharge(first.id, "0.96");
      expect(await buyerCharge(first.id, "0.96")).toBe(firstCharge);
      expect(await available()).toMatchObject({
        available: "0",
        held: "1.04",
      });
      expect(
        await billing.walletsToCurrencies.total(executor, currency.id),
      ).toBe("0.8");
      expect(await service.customerWork.ack({ eventId, stale: true })).toBe(
        false,
      );
      expect(
        (await crm.tasksToStages.findByIdEvent({ id: eventId }))?.pending,
      ).toBe(true);
      expect((await ledger.customerRequest(storeId, eventId))?.state).toBe(
        "held",
      );
      await service.module.subjectsToCrmModuleTasks.setAssignee(
        workTask,
        secondExecutorId,
      );
      await db
        .update(Task)
        .set({
          assignmentRevision: 2,
          assignmentExpiresAt: null,
        })
        .where(eq(Task.id, workTask));
      await crm.tasksToStages.setPending(stageCheckId, true);
      await crm.tasksToStages.setPending(continuationId, true);
      expect((await ledger.reserveCustomerRequest(terms)).id).toBe(hold.id);
      const second = await reserve(
        secondExecutorId,
        secondExecutor,
        continuationId,
        meteredOrder.id,
        hold.id,
      );
      const failed = await reserve(
        secondExecutorId,
        secondExecutor,
        stageCheckId,
        meteredOrder.id,
        hold.id,
      );
      await service.customerWork.ack({ eventId });
      expect((await ledger.customerRequest(storeId, eventId))?.state).toBe(
        "held",
      );
      const paidSecond = await pay(second.id, "1.2");
      const secondCharge = await buyerCharge(second.id, "1.44");
      await crm.tasksToStages.completeWorkReply(continuationId);
      await service.customerWork.ack({ eventId: continuationId });
      await service.customerWork.ack({ eventId: stageCheckId, stale: true });
      expect(
        (await crm.tasksToStages.findByIdEvent({ id: stageCheckId }))?.pending,
      ).toBe(true);
      await ledger.releaseByReservationId(storeId, failed.id);
      await service.customerWork.ack({ eventId: stageCheckId, stale: true });
      await service.customerWork.ack({ eventId: stageCheckId, stale: true });
      expect(await available()).toMatchObject({ available: "-0.4", held: "0" });
      expect(
        await billing.walletsToCurrencies.total(merchant, currency.id),
      ).toBe("2.4");
      expect(
        await billing.walletsToCurrencies.total(secondExecutor, currency.id),
      ).toBe("1.2");
      expect(
        await billing.walletsToCurrencies.total(funding, currency.id),
      ).toBe("3");
      const allocated = async (orderId: string) =>
        (
          await ecommerce.ordersToBillingModuleTransactions.findAllocations({
            orderId,
          })
        ).map((row) => ({
          receipt: row.transactionId,
          purpose: row.variant,
          amount: Number(row.amount),
        }));
      expect(await allocated(meteredOrder.id)).toEqual(
        expect.arrayContaining([
          { receipt: paidFirst.id, purpose: "work-expense", amount: 0.8 },
          { receipt: paidSecond.id, purpose: "work-expense", amount: 1.2 },
          { receipt: firstCharge, purpose: "purchase", amount: 0.96 },
          { receipt: secondCharge, purpose: "purchase", amount: 1.44 },
        ]),
      );
      expect(await allocated(meteredOrder.id)).toHaveLength(4);
      const buyerOrderHistory = await ecommerce.order.walletSettlement.history({
        orderId: meteredOrder.id,
        includeExpenses: false,
      });
      expect(buyerOrderHistory.items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            transactionId: firstCharge,
            amount: "0.96",
            purpose: "purchase",
          }),
          expect.objectContaining({
            transactionId: secondCharge,
            amount: "1.44",
            purpose: "purchase",
          }),
        ]),
      );
      const buyerAccountHistory = await new AccountOverview(service).history(
        new Set([buyer]),
      );
      expect(
        buyerAccountHistory.items.filter(
          ({ purpose }) => purpose === "customer-work-payment",
        ),
      ).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: firstCharge }),
          expect.objectContaining({ id: secondCharge }),
        ]),
      );
      await expect(
        ledger.reserveCustomerRequest({ ...terms, eventId: nextId }),
      ).rejects.toThrow("Insufficient available wallet balance");
      const fixed = await reserve(
        providerSubjectId,
        executor,
        nextId,
        fixedOrder.id,
      );
      const paidFixed = await pay(fixed.id, "0.7");
      expect(await allocated(fixedOrder.id)).toEqual([
        { receipt: paidFixed.id, purpose: "work-expense", amount: 0.7 },
      ]);
      expect(await available()).toMatchObject({ available: "-0.4", held: "0" });

      const rejected = await createEvent(workTask, 5);
      await credit(buyer, "2.4");
      await queueStageWork(rejected);
      const unused = await ledger.reserveCustomerRequest({
        ...terms,
        eventId: rejected,
      });
      await db
        .update(Task)
        .set({ status: "closed" })
        .where(eq(Task.id, workTask));
      await service.customerWork.ack({ eventId: rejected, stale: true });
      expect((await ledger.reservationById(storeId, unused.id)).state).toBe(
        "released",
      );
      expect(await available()).toMatchObject({ available: "2", held: "0" });
      const replied = await createEvent(workTask, 6);
      const lateCheck = await createEvent(workTask, 7, replied);
      await db
        .update(Task)
        .set({
          status: "active",
          assignmentExpiresAt: null,
        })
        .where(eq(Task.id, workTask));
      await queueStageWork(replied);
      await crm.tasksToStages.setPending(lateCheck, true);
      const oldHold = await ledger.reserveCustomerRequest({
        ...terms,
        eventId: replied,
      });
      await crm.tasksToStages.completeWorkReply(replied);
      expect(
        await crm.tasksToStages.findByIdEvent({ id: replied }),
      ).toMatchObject({
        pending: true,
        detail: { workReplyCompleted: true },
      });
      expect((await ledger.reservationById(storeId, oldHold.id)).state).toBe(
        "held",
      );
      await db
        .update(Task)
        .set({ assignmentExpiresAt: new Date(0) })
        .where(eq(Task.id, workTask));
      await service.customerWork.ack({ eventId: replied, stale: true });
      await service.customerWork.ack({ eventId: lateCheck, stale: true });
      expect((await ledger.reservationById(storeId, oldHold.id)).state).toBe(
        "released",
      );
      expect(await available()).toMatchObject({ available: "2", held: "0" });
      expect(await allocated(meteredOrder.id)).toHaveLength(4);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});

it("credits a targeted advance once and returns its unused part on settlement", async () => {
  await ensureSharedFixtures();
  const payer = randomUUID(),
    task = await createTask(storeId);
  const db = getDrizzle({});
  await db.insert(Subject).values({ id: payer });
  try {
    const payerWalletId = await openTestWallet(payer, "45");
    const ledger = service.workLedger;
    const attempt = {
      ...input,
      senderId: payer,
      actorId: payer,
      taskId: task,
      operationKey: "prepaid",
      stageId: "work",
    };
    const owners = service.module.subjectsToBillingModuleWallets;
    const reserved = await saveHistoricalReservation({
      ...attempt,
      workFunding: {
        payer: "store-owner",
        payerWalletId,
        recipientWalletId: await owners.ensureDefaultWallet(recipientId),
        precision: 2,
        provider: {
          subjectId: providerSubjectId,
          walletId: await owners.ensureDefaultWallet(providerSubjectId),
        },
      },
    });
    expect(reserved).toMatchObject({ stageId: "work" });
    const transfer = {
      storeId,
      currencyId,
      taskId: task,
      senderId: payer,
      actorId: payer,
      recipientId: providerSubjectId,
      operationKey: "deposit",
      purpose: "provider-advance",
      amount: "30",
    };
    const advance = await ledger.advanceForExecution(
      transfer,
      reserved.executionId!,
    );
    expect(
      (await ledger.advanceForExecution(transfer, reserved.executionId!)).id,
    ).toEqual(advance.id);
    const claim = {
      storeId,
      reservationKey: "prepaid",
      recipientId,
      providerSubjectId,
      workAmount: "26",
      providerAmount: "20",
    };
    const receipts = await ledger.settle(claim);
    expect(receipts.map((row) => [row.purpose, Number(row.amount)])).toEqual([
      ["agent-work", 6],
      ["unused-provider-advance", 10],
    ]);
    expect((await ledger.settle(claim)).map((row) => row.id)).toEqual(
      receipts.map((row) => row.id),
    );
    expect(
      Number(
        await service.modules.billing.walletsToCurrencies.total(
          payerWalletId,
          currencyId,
        ),
      ),
    ).toBe(19);
  } finally {
    await deleteTaskTransactions([task]);
    await deleteTestSubjects([payer]);
  }
});

it("shares the run and task ceilings across paid steps and funding wallets", async () => {
  await ensureSharedFixtures();
  const task = await createTask(storeId),
    eventId = await createEvent(task, 1);
  const payers = [randomUUID(), randomUUID()];
  const db = getDrizzle({});
  await db.insert(Subject).values(payers.map((id) => ({ id })));
  try {
    for (const payer of payers) {
      await openTestWallet(payer, "80");
    }
    const base = {
      ...input,
      taskId: task,
      amount: "20",
      budget: "50",
      runBudget: "25",
      eventId,
    };
    const candidates = payers.map((payer, i) => ({
      ...base,
      senderId: payer,
      actorId: payer,
      operationKey: `run-step-${i}`,
    }));
    const foreignEvent = await createEvent(taskId, 1);
    await expect(
      reserveExecution({
        ...candidates[0],
        operationKey: "foreign-event",
        eventId: foreignEvent,
      }),
    ).rejects.toThrow("event must belong to the funded task");
    expect(
      await service.module.subjectsToBillingModuleTransactions.byKey(
        storeId,
        "foreign-event",
      ),
    ).toBeUndefined();
    for (const candidate of candidates) {
      await executionForReservation(candidate);
    }
    const claims = await Promise.allSettled(
      candidates.map((candidate) => reserveExecution(candidate)),
    );
    const winner = claims.findIndex((claim) => claim.status === "fulfilled");
    expect(claims.filter((claim) => claim.status === "fulfilled")).toHaveLength(
      1,
    );
    expect(claims[1 - winner]).toMatchObject({
      status: "rejected",
      reason: expect.objectContaining({
        message: expect.stringContaining("Run spending limit"),
      }),
    });
    await expect(
      reserveExecution({ ...candidates[winner], runBudget: "24" }),
    ).rejects.toThrow("terms changed");
    await reserveExecution({
      ...candidates[1 - winner],
      operationKey: "different-event",
      amount: "25",
      eventId: await createEvent(task, 2),
    });
    await expect(
      reserveExecution({
        ...candidates[winner],
        operationKey: "over-task",
        amount: "6",
        eventId: await createEvent(task, 3),
      }),
    ).rejects.toThrow("Task spending limit");
  } finally {
    await deleteTaskTransactions([task]);
    await deleteTestSubjects(payers);
  }
});

it("settles the measured expense beyond the estimate once without spending another run's hold", async () => {
  await ensureSharedFixtures();
  const db = getDrizzle({});
  const currencyId = randomUUID();
  const [storeWallet, agentWallet] = await db
    .insert(Wallet)
    .values([{}, {}])
    .returning();
  await db.insert(WalletOwners).values([
    {
      subjectId: senderId,
      billingModuleWalletId: storeWallet.id,
      variant: "secondary",
    },
    {
      subjectId: recipientId,
      billingModuleWalletId: agentWallet.id,
      variant: "secondary",
    },
  ]);
  const billing = service.modules.billing;
  const ledger = service.workLedger;
  try {
    await db.insert(Currency).values({
      id: currencyId,
      slug: randomUUID(),
      title: "Store USD test",
      symbol: "$",
      minorUnitDigits: 8,
    });
    for (const account of [storeWallet, agentWallet]) {
      await billing.wallet.updateCurrencyPolicy(account.id, "single", [
        currencyId,
      ]);
    }
    const credit = (amount: string) =>
      billing.transaction.creditExternal({
        walletId: storeWallet.id,
        currencyId,
        purpose: "test-funding",
        operationKey: randomUUID(),
        amount,
      });
    await credit("8");
    const reservation = {
      storeId,
      currencyId,
      taskId,
      senderId,
      recipientId,
      actorId: senderId,
      purpose: "agent-work",
      amount: "2",
      workFunding: {
        payer: "store-owner" as const,
        actualCost: true as const,
        payerWalletId: storeWallet.id,
        recipientWalletId: agentWallet.id,
        precision: 8,
      },
    };
    await expect(
      reserveExecution({
        ...reservation,
        operationKey: randomUUID(),
        budget: "3",
      }),
    ).rejects.toThrow("uncapped store-funded work");
    await expect(
      reserveExecution({
        ...reservation,
        operationKey: randomUUID(),
        workFunding: { ...reservation.workFunding, payer: "customer" },
      }),
    ).rejects.toThrow("uncapped store-funded work");
    const actions = ["first", "second"].map((label) => ({
      ...reservation,
      operationKey: label + randomUUID(),
    }));
    for (const action of actions) {
      await executionForReservation(action);
    }
    const held = await Promise.all(actions.map(reserveExecution));
    for (const row of held) {
      expect(row.workFunding?.actualCost).toBe(true);
      await recordUsage(row.executionId!, "6");
    }
    const settle = (id: string, workAmount = "6") =>
      ledger.settleByReservationId({ storeId, reservationId: id, workAmount });
    await expect(settle(held[0].id, "5")).rejects.toThrow(
      "recorded provider cost",
    );
    const claims = await Promise.allSettled(held.map((row) => settle(row.id)));
    const winner = claims.findIndex((claim) => claim.status === "fulfilled");
    expect(claims.filter((claim) => claim.status === "fulfilled")).toHaveLength(
      1,
    );
    expect(claims[1 - winner]).toMatchObject({
      status: "rejected",
      reason: expect.objectContaining({
        message: expect.stringContaining(
          "Insufficient available wallet balance",
        ),
      }),
    });
    const remaining = held[1 - winner];
    expect(await ledger.reservationById(storeId, remaining.id)).toMatchObject({
      state: "held",
      providerWork: { state: "received", usd: "6" },
    });
    await expect(
      ledger.releaseByReservationId(storeId, remaining.id),
    ).rejects.toThrow("must be settled");
    const total = (walletId: string) =>
      billing.walletsToCurrencies.total(walletId, currencyId);
    expect(Number(await total(storeWallet.id))).toBe(2);
    expect(Number(await total(agentWallet.id))).toBe(6);
    await credit("4");
    const [first, retry] = await Promise.all([
      settle(remaining.id),
      settle(remaining.id),
    ]);
    expect(first.map((row) => row.id)).toEqual(retry.map((row) => row.id));
    expect(Number(await total(storeWallet.id))).toBe(0);
    expect(Number(await total(agentWallet.id))).toBe(12);
    expect(
      Number(
        (await billing.transaction.obligations(storeWallet.id, currencyId))
          .held,
      ),
    ).toBe(0);
  } finally {
    const transactionIds = db
      .select({ id: Denominations.transactionId })
      .from(Denominations)
      .where(eq(Denominations.currencyId, currencyId));
    await removeFixtureWalletPayments(
      db,
      (await transactionIds).map(({ id }) => id),
      [currencyId],
    );
    await db
      .delete(ExecutionTransactions)
      .where(
        inArray(
          ExecutionTransactions.billingModuleTransactionId,
          transactionIds,
        ),
      );
    await db
      .delete(Settlements)
      .where(inArray(Settlements.sourceTransactionId, transactionIds));
    await db.delete(Operation).where(inArray(Operation.id, transactionIds));
    await db.delete(Execution).where(eq(Execution.currencyId, currencyId));
    await db.delete(Funds).where(eq(Funds.currencyId, currencyId));
    await db
      .delete(WalletOwners)
      .where(
        inArray(WalletOwners.billingModuleWalletId, [
          storeWallet.id,
          agentWallet.id,
        ]),
      );
    await db
      .delete(Wallet)
      .where(inArray(Wallet.id, [storeWallet.id, agentWallet.id]));
    await db.delete(Currency).where(eq(Currency.id, currencyId));
  }
});

it("shows the seller 8 spent from a reservation of 12 separately from the buyer payment of 15 after funding changes", async () => {
  await ensureSharedFixtures();
  const db = getDrizzle({});
  const complete = new Error("fixture rollback");
  await expect(
    withConsistencyTransaction(db, async () => {
      const db = consistencyContext.getStore()!.database!;
      const orderId = randomUUID();
      await db
        .insert(Order)
        .values({ id: orderId, type: "history", status: "paid" });
      const owners = service.module.subjectsToBillingModuleWallets;
      const assignments =
        service.modules.ecommerce.storesToBillingModuleWallets;
      const wallets = service.modules.billing.wallet;
      const [opening, next] = await db
        .insert(Wallet)
        .values([{}, {}])
        .returning();
      for (const wallet of [opening, next]) {
        await wallets.updateCurrencyPolicy(wallet.id, "single", [currencyId]);
        await owners.create({
          data: {
            billingModuleWalletId: wallet.id,
            subjectId: senderId,
            variant: "secondary",
          },
        });
      }
      await db
        .insert(Funds)
        .values({ walletId: opening.id, currencyId, amount: "12" });
      const assigned = await assignments.assign({
        storeId,
        walletId: opening.id,
        role: "work-funding",
        currencyId,
      });
      const providerWalletId =
        await owners.ensureDefaultWallet(providerSubjectId);
      const historicalFunding = {
        payer: "store-owner" as const,
        payerWalletId: opening.id,
        recipientWalletId: await owners.ensureDefaultWallet(recipientId),
        assignmentId: assigned.id,
        precision: 2,
        orderId,
        provider: { subjectId: providerSubjectId, walletId: providerWalletId },
      };
      const reservationKey = randomUUID(),
        ledger = service.workLedger;
      const held = await saveHistoricalReservation({
        ...input,
        operationKey: reservationKey,
        amount: "12",
        workFunding: historicalFunding,
      });
      const [other] = await db
        .insert(Currency)
        .values({ title: "Other", symbol: "O", slug: randomUUID() })
        .returning();
      await expect(
        wallets.updateCurrencyPolicy(providerWalletId, "single", [other.id]),
      ).rejects.toThrow("open obligation");
      await expect(
        ledger.settle({
          storeId,
          reservationKey,
          recipientId,
          workAmount: "8",
          providerSubjectId: randomUUID(),
          providerAmount: "3",
        }),
      ).rejects.toThrow("differs from funded work");
      const { budget, ...payment } = input;
      await ledger.advanceForExecution(
        {
          ...payment,
          operationKey: randomUUID(),
          amount: "5",
          purpose: "provider-advance",
          recipientId: providerSubjectId,
        },
        held.executionId!,
      );
      await assignments.assign({
        storeId,
        walletId: next.id,
        role: "work-funding",
        currencyId,
      });
      const following = await assignments.settlement(
        storeId,
        "work-funding",
        currencyId,
      );
      expect(following?.walletId).toBe(next.id);
      const settlement = {
        storeId,
        reservationKey,
        recipientId,
        workAmount: "8",
        providerSubjectId,
        providerAmount: "3",
      };
      await ledger.settle(settlement);
      await ledger.settle(settlement);
      const posted = await service.modules.billing.transaction.findByIdReceipt({
        id: held.id,
      });
      expect(posted?.state).toBe("settled");
      expect(posted?.settlement?.workAmount).toBe("8");
      const assignmentsForOrder =
        await service.modules.ecommerce.ordersToBillingModuleTransactions.findAllocations(
          { orderId },
        );
      expect(assignmentsForOrder).toHaveLength(1);
      expect(assignmentsForOrder[0]).toMatchObject({
        transactionId: held.id,
        variant: "work-expense",
      });
      expect(Number(assignmentsForOrder[0].amount)).toBe(8);
      expect(
        await service.modules.billing.walletsToCurrencies.total(
          opening.id,
          currencyId,
        ),
      ).toBe("4");
      expect(
        await service.modules.billing.walletsToCurrencies.total(
          next.id,
          currencyId,
        ),
      ).toBe("0");
      const { billing, ecommerce } = service.modules;
      const intent = await billing.paymentIntent.create({
        data: { amount: 15, type: "one_off", status: "processing" },
      });
      const invoice = await billing.invoice.create({
        data: { amount: 15, status: "open", provider: "dummy" },
      });
      await billing.paymentIntentsToInvoices.create({
        data: { paymentIntentId: intent.id, invoiceId: invoice.id },
      });
      await billing.paymentIntentsToCurrencies.create({
        data: { paymentIntentId: intent.id, currencyId },
      });
      await billing.paymentIntent.settlePayment({
        invoiceId: invoice.id,
        provider: "dummy",
        amount: 15,
      });
      await ecommerce.ordersToBillingModulePaymentIntents.create({
        data: { orderId, billingModulePaymentIntentId: intent.id },
      });
      await ecommerce.ordersToBillingModuleCurrencies.create({
        data: { orderId, billingModuleCurrencyId: currencyId, amount: "15" },
      });
      await ecommerce.storesToOrders.create({ data: { storeId, orderId } });
      await service.module.subjectsToEcommerceModuleOrders.create({
        data: { subjectId: recipientId, ecommerceModuleOrderId: orderId },
      });
      await service.module.subjectsToEcommerceModuleStores.create({
        data: {
          subjectId: senderId,
          ecommerceModuleStoreId: storeId,
          variant: "owner",
        },
      });
      const seller = new StoreOrderPayments(service);
      const buyer = new OrderPayments(service);
      const sellerHistory = await seller.execute(senderId, {
        orderId,
        storeId,
      });
      const [invoicePayment] =
        await billing.paymentIntent.module.invoicesToTransactions.find({
          params: {
            filters: {
              and: [
                { column: "invoiceId", method: "eq", value: invoice.id },
                { column: "variant", method: "eq", value: "payment" },
              ],
            },
          },
        });
      const purchaseRow = expect.objectContaining({
        purpose: "purchase",
        source: "external",
        invoiceId: invoice.id,
        receiptId: invoicePayment.transactionId,
        amount: "15",
      });
      expect(sellerHistory).toHaveLength(2);
      expect(sellerHistory).toEqual(
        expect.arrayContaining([
          purchaseRow,
          expect.objectContaining({
            purpose: "work-expense",
            source: "wallet",
            receiptId: held.id,
            amount: "8",
          }),
        ]),
      );
      expect(await buyer.execute(recipientId, { orderId })).toEqual([
        purchaseRow,
      ]);
      await expect(
        seller.execute(recipientId, { orderId, storeId }),
      ).rejects.toThrow("Store ownership required");
      await expect(
        buyer.execute(providerSubjectId, { orderId }),
      ).rejects.toThrow(/Purchase .*unavailable/);
      throw complete;
    }),
  ).rejects.toBe(complete);
});
