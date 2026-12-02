import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  createAppAssembly,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { createService } from "@sps/rbac/models/execution/backend/app/api/src/lib/bootstrap";
import { Hono } from "hono";
import { signJwt } from "@sps/backend-utils";
import { bootstrap as bootstrapRbac } from "@sps/rbac/backend/app/api/src/lib/bootstrap";
import {
  providerConnections,
  changeProviderConnection,
} from "@sps/rbac/models/subject/sdk/server/src/lib/singlepage/provider-connections";
import { workAccounts } from "../../test-utils/work-accounts";
import { Provider as KvProvider } from "@sps/providers-kv";
import {
  currencyPrecision,
  KV_PROVIDER,
  RBAC_JWT_SECRET,
} from "@sps/shared-utils";
import { loadScenarioEnv } from "../issue-154/test-utils/env";

loadScenarioEnv();
const rollback = new Error("rollback scenario fixtures");
const savedEnvironment = {
  SPS_PROVIDER_SECRET_DIR: process.env.SPS_PROVIDER_SECRET_DIR,
  SPS_PROVIDER_ACTIVE_MASTER_KEY: process.env.SPS_PROVIDER_ACTIVE_MASTER_KEY,
  SPS_PROVIDER_MASTER_KEYS: process.env.SPS_PROVIDER_MASTER_KEYS,
};
let vault: string;

beforeAll(async () => {
  vault = await mkdtemp(path.join(tmpdir(), "sps-test-work-"));
  process.env.SPS_PROVIDER_SECRET_DIR = vault;
  process.env.SPS_PROVIDER_ACTIVE_MASTER_KEY = "scenario";
  process.env.SPS_PROVIDER_MASTER_KEYS = JSON.stringify({
    scenario: randomBytes(32).toString("base64"),
  });
});

afterAll(async () => {
  for (const [key, value] of Object.entries(savedEnvironment)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  await rm(vault, { recursive: true, force: true });
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

it.each(["openrouter", "openai"] as const)(
  "settles a customer-funded CRM chat reply and reconciles a historic store-funded %s reservation",
  async (provider) => {
    const apiHost = "http://provider-settings.test";
    const app = new Hono();
    const external = jest.fn(
      async (url: RequestInfo | URL, _init?: RequestInit) => {
        expect(String(url)).toBe(
          provider === "openrouter"
            ? "https://openrouter.ai/api/v1/chat/completions"
            : "https://api.openai.com/v1/chat/completions",
        );
        return Response.json({
          id: "scenario-completion",
          choices: [
            {
              message: {
                content: "The selected phone uses a lithium-ion battery.",
              },
            },
          ],
          usage: {
            prompt_tokens: 40,
            completion_tokens: 10,
            ...(provider === "openrouter" ? { cost: 0.001 } : {}),
          },
        });
      },
    );
    const network = jest
      .spyOn(globalThis, "fetch")
      .mockImplementation((url, init) =>
        String(url).startsWith(apiHost + "/")
          ? Promise.resolve(app.request(String(url), init))
          : external(url, init),
      );
    try {
      await getDrizzle({}).transaction(async (tx) =>
        withConsistencyDatabase(tx, async () => {
          const assembly = createAppAssembly();
          const service = createService(assembly);
          // This fixture dispatches its events inside the transaction that owns them.
          jest.spyOn(service, "wakeCustomerWork").mockImplementation(() => {});
          const { app: rbacApp } = await bootstrapRbac(assembly);
          app.route("/api/rbac", rbacApp.hono);
          const { rbac, ecommerce, crm } = service.modules;
          const owner = await rbac.subject.create({
            data: { variant: "default" },
          });
          const customer = await rbac.subject.create({
            data: { variant: "default" },
          });
          const identity = await rbac.identity.create({
            data: {
              provider: "email_and_password",
              email: `scenario-${customer.id}@example.invalid`,
            },
          });
          await rbac.subjectsToIdentities.create({
            data: { subjectId: customer.id, identityId: identity.id },
          });
          const ownerIdentity = await rbac.identity.create({
            data: {
              provider: "email_and_password",
              email: `owner-${owner.id}@example.invalid`,
            },
          });
          await rbac.subjectsToIdentities.create({
            data: { subjectId: owner.id, identityId: ownerIdentity.id },
          });
          const store = await ecommerce.store.create({ data: {} });
          const product = await ecommerce.product.create({
            data: { adminTitle: "Scenario phone" },
          });
          const offer = await ecommerce.storesToProducts.create({
            data: {
              storeId: store.id,
              productId: product.id,
              sku: randomUUID(),
            },
          });
          const storeId = store.id;
          const { usd, open, storeWallet } = await workAccounts(
            rbac.subject,
            storeId,
            owner.id,
          );
          const currencyId = usd.id;
          const customerWallet = await open(customer.id);
          await service.modules.billing.walletsToCurrencies.applyDelta(
            customerWallet,
            currencyId,
            "20",
          );
          await rbac.subjectsToEcommerceModuleStores.create({
            data: {
              subjectId: owner.id,
              ecommerceModuleStoreId: storeId,
              variant: "owner",
            },
          });
          const employee = await rbac.subject.crmWorkspace.execute(owner.id, {
            kind: "create-employee",
            employee: {
              storeId,
              name: "Phone support",
              operationKey: randomUUID(),
            },
          });
          if (employee.kind !== "create-employee")
            throw new Error("Expected a store employee");
          const agentWallet = await open(employee.data.id);
          await crm.funnel.save({
            storeId,
            name: "Product question",
            kind: "consultation",
            bindings: { offerIds: [offer.id] },
            definition: {
              initialStageId: "reply",
              workFunding: {
                payer: "customer",
                currencyId,
                maxTaskAmount: "20",
                maxRunAmount: "5",
              },
              stages: [
                {
                  id: "reply",
                  name: "Reply",
                  defaultAssigneeSubjectId: employee.data.id,
                  instruction: "Answer the product question.",
                  actions: [],
                },
              ],
            },
          });
          const initial = await rbac.subject.customerWork.execute(customer.id, {
            operation: "ask",
            storeId,
            offerId: offer.id,
            productId: product.id,
            operationKey: randomUUID(),
          });
          const task = await crm.task.get({ storeId, taskId: initial.taskId });
          if (!task.assigneeId)
            throw new Error("Consultation must have an assigned assistant");
          const ownerToken = await signJwt(
            { subjectId: owner.id, type: "access", lifetimeInSeconds: 600 },
            RBAC_JWT_SECRET!,
          );
          const options = {
            headers: { Authorization: `Bearer ${ownerToken}` },
          };
          const sdk = { id: owner.id, storeId, host: apiHost, options };
          const url = `/api/rbac/subjects/${owner.id}/stores/${storeId}/provider-connections`;
          const credential = "synthetic-test-credential";
          const connected = await changeProviderConnection({
            ...sdk,
            data: {
              operation: "connect",
              storeId,
              label: provider,
              provider,
              externalAccount: "scenario-account",
              secret: credential,
            },
          });
          const model = "scenario-model";
          const terms = {
            maxInputTokens: 32000,
            maxOutputTokens: 128,
            maxCostUsd: "1",
            inputUsdPerMillion: "2",
            outputUsdPerMillion: "4",
            settlementCurrency: "usd" as const,
            workMultiplier: "1.5",
            version: "test-v1",
          };
          await changeProviderConnection({
            ...sdk,
            data: {
              ...(provider === "openai"
                ? { operation: "assign-default" as const }
                : {
                    operation: "assign" as const,
                    assistantId: task.assigneeId,
                  }),
              storeId,
              connectionId: connected.id,
              capability: "text",
              model,
              terms,
            },
          });
          const customerToken = await signJwt(
            { subjectId: customer.id, type: "access", lifetimeInSeconds: 600 },
            RBAC_JWT_SECRET!,
          );
          const customerOptions = {
            headers: { Authorization: `Bearer ${customerToken}` },
          };
          expect((await app.request(url, customerOptions)).status).toBe(401);
          expect(
            (
              await app.request(
                url.replace(owner.id, customer.id),
                customerOptions,
              )
            ).status,
          ).toBe(403);
          const unapproved = await rbac.subject.customerWork.execute(
            customer.id,
            {
              operation: "message",
              storeId,
              taskId: initial.taskId,
              operationKey: randomUUID(),
              text: "Before agreement",
            },
          );
          const request = unapproved.messages.find(
            (row) => row.body === "Before agreement",
          );
          if (!request) throw new Error("Expected pre-consent message");
          expect(
            await rbac.subject.customerWork.pendingForMessage({
              threadId: initial.threadId,
              messageId: request.id,
            }),
          ).toBeNull();
          const quote = await rbac.subject.customerWork.viewForThread(
            customer.id,
            initial.threadId,
          );
          if (!quote?.price)
            throw new Error("Expected current prices before approval");
          await rbac.subject.customerWork.execute(customer.id, {
            operation: "approve-budget",
            storeId,
            taskId: task.id,
            operationKey: randomUUID(),
            maximum: "20",
            priceKey: quote.price.key,
          });
          const posted = await rbac.subject.customerWork.execute(customer.id, {
            operation: "message",
            storeId,
            taskId: initial.taskId,
            operationKey: randomUUID(),
            text: "Which battery does this phone use?",
          });
          const item = posted.messages.find(
            (row) => row.body === "Which battery does this phone use?",
          );
          if (!item) throw new Error("Customer message missing");
          const pending = await rbac.subject.customerWork.pendingForMessage({
            threadId: posted.threadId,
            messageId: item.id,
          });
          if (!pending) throw new Error("Assigned CRM event missing");
          const reply = await service.dispatch(pending);
          expect(reply.state).toBe("delivered");
          expect(await service.dispatch(pending)).toEqual(reply);
          expect(external).toHaveBeenCalledTimes(1);
          const view = await rbac.subject.customerWork.viewForThread(
            customer.id,
            initial.threadId,
          );
          expect(
            view?.messages.filter((row) => row.body.includes("lithium-ion")),
          ).toHaveLength(1);
          const report = await providerConnections(sdk);
          expect(JSON.stringify(report)).not.toContain(credential);
          expect(
            (await app.request(url, options)).headers.get("Cache-Control"),
          ).toBe("private, no-store");
          const held = report.operations.find(
            (op) =>
              op.kind === "reserve" && op.providerWork?.executionId === reply.id,
          );
          const transfers = report.operations.filter(
            (op) => op.kind === "transfer" && op.reservationId === held?.id,
          );
          expect(held?.providerWork).toMatchObject({
            provider,
            providerSettlement: "external",
            executionId: reply.id,
            stepKey: "reply",
            eventId: pending.eventId,
            state: "delivered",
            basis: provider === "openrouter" ? "provider" : "rate-card",
          });
          expect(transfers).toHaveLength(2);
          const charge = provider === "openrouter" ? 0.001 : 0.00012;
          expect(
            Number(transfers.find((op) => op.senderId === customer.id)?.amount),
          ).toBeCloseTo(charge * 1.5, 10);
          expect(
            Number(
              transfers.find(
                (op) =>
                  op.recipientId === employee.data.id &&
                  op.senderId === owner.id,
              )?.amount,
            ),
          ).toBeCloseTo(charge, 10);
          expect(
            Number(
              await service.modules.billing.walletsToCurrencies.total(
                customerWallet,
                currencyId,
              ),
            ),
          ).toBeCloseTo(20 - charge * 1.5, 10);
          expect(
            Number(
              await service.modules.billing.walletsToCurrencies.total(
                agentWallet,
                currencyId,
              ),
            ),
          ).toBeCloseTo(charge, 10);
          expect(
            Number(
              await service.modules.billing.walletsToCurrencies.total(
                storeWallet,
                currencyId,
              ),
            ),
          ).toBeCloseTo(charge * 0.5, 10);
          const ambiguous = await rbac.subject.customerWork.execute(
            customer.id,
            {
              operation: "message",
              storeId,
              taskId: initial.taskId,
              operationKey: randomUUID(),
              text: "One more question",
            },
          );
          const messageId = ambiguous.messages.find(
            (row) => row.body === "One more question",
          )?.id;
          if (!messageId) throw new Error("Second customer event missing");
          const second = await rbac.subject.customerWork.pendingForMessage({
            threadId: ambiguous.threadId,
            messageId,
          });
          if (!second) throw new Error("Second work request missing");
          external.mockRejectedValueOnce(new Error("Transport interrupted"));
          const unknown = await service.dispatch(second);
          expect(unknown.state).toBe("unknown");
          expect(await service.dispatch(second)).toEqual(unknown);
          const otherConnection = await changeProviderConnection({
            ...sdk,
            data: {
              operation: "connect",
              storeId,
              label: "Second provider account",
              provider,
              externalAccount: "other",
              secret: credential,
            },
          });
          const post = (data: object) =>
            app.request(url, {
              ...options,
              method: "POST",
              body: JSON.stringify({ data }),
            });
          const wrongScope = {
            operation: "reconcile",
            storeId,
            connectionId: otherConnection.id,
          };
          const foreign = await post({ ...wrongScope, executionId: unknown.id });
          const missing = await post({
            ...wrongScope,
            executionId: randomUUID(),
          });
          for (const response of [foreign, missing]) {
            expect(response.status).toBe(404);
            expect(await response.json()).toMatchObject({
              error: "Not Found error. Provider operation rejected",
            });
          }
          const heldUnknown = (await providerConnections(sdk)).operations.find(
            (row) => row.providerWork?.executionId === unknown.id,
          );
          expect(heldUnknown?.providerWork?.reconcileRequested).toBeFalsy();
          const resolution =
            provider === "openai"
              ? { kind: "no-charge" as const, reference: "statement-218" }
              : {
                  kind: "charged" as const,
                  reference: "statement-418",
                  usd: "0.0004",
                  inputTokens: 12,
                  outputTokens: 6,
                };
          await changeProviderConnection({
            ...sdk,
            data: {
              operation: "reconcile",
              storeId,
              connectionId: connected.id,
              executionId: unknown.id,
              resolution,
            },
          });
          await service.reconcile(30, storeId);
          const reconciled = (await providerConnections(sdk)).operations.find(
            (op) => op.providerWork?.executionId === unknown.id,
          );
          expect(reconciled?.state).toBe(
            provider === "openai" ? "released" : "settled",
          );
          expect(reconciled?.providerWork?.resolution).toMatchObject({
            ...resolution,
            actorId: owner.id,
          });
          expect(reconciled?.providerWork?.state).toBe("failed");
          expect(external).toHaveBeenCalledTimes(2);
          const connection = report.connections.find(
            ({ id }) => id === connected.id,
          );
          if (!connection) {
            throw new Error("Expected the configured provider connection");
          }
          const historicFunnel = await crm.funnel.save({
            storeId,
            name: "Store-funded provider work",
            kind: "consultation",
            definition: {
              initialStageId: "prepare",
              workFunding: { payer: "store-owner", currencyId },
              stages: [{ id: "prepare", name: "Prepare", actions: [] }],
            },
          });
          const opened = await crm.task.open({
            storeId,
            funnelId: historicFunnel.id,
            customerId: owner.id,
            actorId: owner.id,
            operationKey: randomUUID(),
          });
          const historicTask = await crm.task.assign({
            storeId,
            taskId: opened.id,
            expectedRevision: opened.revision,
            actorId: owner.id,
            assigneeId: employee.data.id,
            assigneeKind: "ai",
            operationKey: randomUUID(),
          });
          expect(historicTask.orderId).toBeNull();
          const [historicStage, historicEvent] = await Promise.all([
            crm.tasksToStages.stateForTask(
              historicTask.id,
              historicTask.stageId,
            ),
            crm.tasksToStages.byOperation(
              historicTask.id,
              historicTask.openingKey,
            ),
          ]);
          if (!historicStage || !historicEvent) {
            throw new Error(
              "Expected a stable store task stage and its opening event",
            );
          }
          const historic = await service.create({
            data: {
              assignmentRevision: historicTask.assignmentRevision,
              publicationId: historicTask.publicationId,
              stepKey: "request-routing",
              capability: "decision",
              providerConnectionId: connected.id,
              providerIdentityId: connection.identityId,
              credentialVersion: connection.version,
              provider,
              externalAccount: connection.externalAccount,
              model,
              terms,
              currencyId,
              maximum: "1",
              state: "unknown",
            },
          });
          await service.stageLinks.link({
            executionId: historic.id,
            crmModuleTaskStageId: historicStage.id,
            crmModuleTaskStageEventId: historicEvent.id,
          });
          await rbac.subject.workParticipants.create({
            data: {
              executionId: historic.id,
              subjectId: owner.id,
              variant: "requester",
              origin: true,
            },
          });
          await rbac.subject.workParticipants.create({
            data: {
              executionId: historic.id,
              subjectId: historicTask.assigneeId,
              variant: "executor",
              origin: true,
            },
          });
          const ledger = rbac.subject.workLedger;
          const providerWallet = await open(connection.subjectId);
          await service.modules.billing.walletsToCurrencies.applyDelta(
            storeWallet,
            currencyId,
            "20",
          );
          const oldHold = await ledger.reserve({
            storeId,
            taskId: historicTask.id,
            actorId: owner.id,
            senderId: owner.id,
            recipientId: employee.data.id,
            currencyId,
            operationKey: `work:${historic.id}`,
            purpose: "agent-work",
            amount: "1",
            budget: "20",
            workFunding: {
              payer: "store-owner",
              payerWalletId: storeWallet,
              recipientWalletId: agentWallet,
              provider: {
                subjectId: connection.subjectId,
                walletId: providerWallet,
              },
              precision: currencyPrecision(usd),
            },
          });
          await service.transactionLinks.create({
            data: {
              executionId: historic.id,
              billingModuleTransactionId: oldHold.id,
              variant: "reservation",
            },
          });
          await ledger.changeProviderWorkByReservationId(
            storeId,
            oldHold.id,
            () => ({
              connectionId: connected.id,
              provider,
              externalAccount: historic.externalAccount,
              model: historic.model,
              state: "unknown",
            }),
          );
          const advanceData = {
            operation: "fund" as const,
            storeId,
            connectionId: connected.id,
            executionId: historic.id,
            taskId: historicTask.id,
            currencyId,
            amount: "0.00000001",
            operationKey: randomUUID(),
          };
          const advance = await changeProviderConnection({
            ...sdk,
            data: advanceData,
          });
          await expect(
            changeProviderConnection({ ...sdk, data: advanceData }),
          ).resolves.toEqual(advance);
          const historicStatement = {
            kind: "charged" as const,
            reference: "old-owner-statement",
            usd: "0.0004",
            inputTokens: 12,
            outputTokens: 6,
          };
          const statement = await changeProviderConnection({
            ...sdk,
            data: {
              operation: "reconcile",
              storeId,
              connectionId: connected.id,
              executionId: historic.id,
              resolution: historicStatement,
            },
          });
          expect(statement.id).toBe(oldHold.id);
          await service.reconcile(30, storeId);
          const history = await providerConnections(sdk);
          expect(
            history.operations.find((row) => row.id === advance.id),
          ).toMatchObject({ reservationId: oldHold.id, senderId: owner.id });
          expect(
            history.operations.find((row) => row.id === oldHold.id),
          ).toMatchObject({
            state: "settled",
            providerWork: {
              executionId: historic.id,
              stepKey: historic.stepKey,
              eventId: historicEvent.id,
              publicationId: historic.publicationId,
              resolution: { ...historicStatement, actorId: owner.id },
            },
          });
          const historicTransfers = history.operations.filter(
            ({ reservationId }) => reservationId === oldHold.id,
          );
          expect(historicTransfers).toHaveLength(3);
          expect(historicTransfers).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                id: advance.id,
                recipientId: connection.subjectId,
              }),
              expect.objectContaining({
                purpose: "agent-work",
                senderId: owner.id,
                recipientId: employee.data.id,
                amount: "0.000599990000",
              }),
              expect.objectContaining({
                purpose: "provider-work",
                senderId: employee.data.id,
                recipientId: connection.subjectId,
                amount: "0.000399990000",
              }),
            ]),
          );
          if (provider === "openrouter") {
            const text = "Check a generation with delayed usage";
            const next = await rbac.subject.customerWork.execute(customer.id, {
              operation: "message",
              storeId,
              taskId: task.id,
              operationKey: randomUUID(),
              text,
            });
            const message = next.messages.find((row) => row.body === text);
            if (!message)
              throw new Error("Missing message for automatic reconciliation");
            const event = await rbac.subject.customerWork.pendingForMessage({
              threadId: next.threadId,
              messageId: message.id,
            });
            if (!event)
              throw new Error("Missing assigned reconciliation event");
            const generationId = "known-generation-418";
            external.mockResolvedValueOnce(
              Response.json({ id: generationId }, { status: 502 }),
            );
            const interrupted = await service.dispatch(event);
            expect(interrupted.state).toBe("unknown");
            external.mockImplementationOnce(async (url, init) => {
              expect(String(url)).toBe(
                "https://openrouter.ai/api/v1/generation?id=" + generationId,
              );
              expect(init?.method ?? "GET").toBe("GET");
              return Response.json({
                data: {
                  id: generationId,
                  total_cost: 0.0004,
                  native_tokens_prompt: 12,
                  native_tokens_completion: 6,
                },
              });
            });
            await service.reconcile(30, storeId);
            const updated = await providerConnections(sdk);
            const entry = updated.operations.find(
              (op) => op.providerWork?.executionId === interrupted.id,
            );
            expect(entry).toMatchObject({
              state: "settled",
              providerWork: { basis: "provider", state: "failed" },
            });
            await service.reconcile(30, storeId);
            expect(external).toHaveBeenCalledTimes(4);
          }
          throw rollback;
        }),
      );
      throw new Error("Expected scenario rollback");
    } catch (error) {
      if (error !== rollback) throw error;
    } finally {
      network.mockRestore();
    }
  },
  90_000,
);
