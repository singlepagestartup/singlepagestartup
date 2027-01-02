import { randomUUID } from "node:crypto";
import Decimal from "decimal.js";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as Invoice } from "@sps/billing/models/invoice/backend/repository/database";
import { Table as PaymentIntent } from "@sps/billing/models/payment-intent/backend/repository/database";
import { withConsistencyDatabase } from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { createService } from "@sps/rbac/models/execution/backend/app/api/src/lib/bootstrap";
import { Table as Identity } from "@sps/rbac/models/identity/backend/repository/database";
import { Table as SubjectIdentity } from "@sps/rbac/relations/subjects-to-identities/backend/repository/database";
import { Hono } from "hono";
import { signJwt } from "@sps/backend-utils";
import { bootstrap as bootstrapRbac } from "@sps/rbac/backend/app/api/src/lib/bootstrap";
import {
  providerConnections,
  connectStoreProvider,
  revokeStoreProvider,
  reconcileStoreProvider,
} from "@sps/rbac/models/subject/sdk/server/src/lib/singlepage/provider-connections";
import {
  askCustomerWork,
  sendCustomerWorkMessage,
  customerWorkForThread,
} from "@sps/rbac/models/subject/sdk/server/src/lib/singlepage/ecommerce-module/customer-work";
import { createScenarioAssembly } from "../../../test-utils/assembly";
import { workAccounts } from "../../../test-utils/work-accounts";
import { Provider as KvProvider } from "@sps/providers-kv";
import {
  currencyPrecision,
  KV_PROVIDER,
  RBAC_JWT_SECRET,
} from "@sps/shared-utils";
import { loadScenarioEnv } from "../../issue-154/test-utils/env";

loadScenarioEnv();
const rollback = new Error("rollback scenario fixtures");

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

it.each(["openrouter", "openai"] as const)(
  "settles and reconciles store-funded CRM work through its %s execution",
  async (provider) => {
    const credential = "synthetic-support-credential";
    const model = "scenario-model";
    const apiHost = "http://provider-settings.test";
    const app = new Hono();
    const external = jest.fn(
      async (url: RequestInfo | URL, init?: RequestInit) => {
        expect(
          new Headers(init?.headers).get("authorization") ===
            `Bearer ${credential}`,
        ).toBe(true);
        expect(String(url)).toBe(
          provider === "openrouter"
            ? "https://openrouter.ai/api/v1/chat/completions"
            : "https://api.openai.com/v1/chat/completions",
        );
        expect(JSON.parse(String(init?.body)).model).toBe(model);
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
          const assembly = createScenarioAssembly();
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
            storeWallet,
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
          const employee =
            await rbac.subject.ecommerceModuleStoreFindByIdEmployeeCreate.execute(
              owner.id,
              {
                storeId,
                name: "Phone support",
                operationKey: randomUUID(),
              },
            );
          if (employee.kind !== "create-employee")
            throw new Error("Expected a store employee");
          const agentWallet = (
            await rbac.subject.workPayment.agentPayoutOptions(
              storeId,
              employee.data.id,
            )
          )?.selectedWalletId;
          if (!agentWallet)
            throw new Error("Expected automatic employee payouts");
          await ecommerce.storesToCrmModuleFunnels.save({
            storeId,
            name: "Product question",
            kind: "consultation",
            definition: {
              initialStageId: "reply",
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
          const customerToken = await signJwt(
            { subjectId: customer.id, type: "access", lifetimeInSeconds: 600 },
            RBAC_JWT_SECRET!,
          );
          const customerOptions = {
            headers: { Authorization: `Bearer ${customerToken}` },
          };
          const customerSdk = {
            id: customer.id,
            host: apiHost,
            options: customerOptions,
          };
          const initial = await askCustomerWork({
            ...customerSdk,
            data: {
              storeId,
              offerId: offer.id,
              productId: product.id,
              operationKey: randomUUID(),
            },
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
          const finances = async () => {
            const balances = await Promise.all(
              [storeWallet, customerWallet, agentWallet].map((id) =>
                service.modules.billing.walletsToCurrencies.total(
                  id,
                  currencyId,
                ),
              ),
            );
            return {
              balances,
              operations: (await providerConnections(sdk)).operations,
              transactions: await tx.$count(Transaction),
              invoices: await tx.$count(Invoice),
              intents: await tx.$count(PaymentIntent),
            };
          };
          const workRequest = async (text: string) => {
            const posted = await sendCustomerWorkMessage({
              ...customerSdk,
              data: {
                storeId,
                taskId: initial.taskId,
                operationKey: randomUUID(),
                text,
              },
            });
            const message = posted.messages.find((row) => row.body === text);
            if (!message) throw new Error("Missing customer message");
            const event = await rbac.subject.customerWork.pendingForMessage({
              threadId: posted.threadId,
              messageId: message.id,
            });
            if (!event) throw new Error("Missing assigned CRM event");
            return event;
          };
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
          const models = [{ capability: "text" as const, model, terms }];
          const connected = await connectStoreProvider({
            ...sdk,
            agentSubjectId: task.assigneeId,
            data: {
              provider,
              label: provider,
              externalAccount: "scenario-account",
              secret: credential,
              models,
            },
          });
          expect((await app.request(url, customerOptions)).status).toBe(401);
          expect(
            (
              await app.request(
                url.replace(owner.id, customer.id),
                customerOptions,
              )
            ).status,
          ).toBe(403);
          const pending = await workRequest(
            "Which battery does this phone use?",
          );
          const reply = await service.dispatch(pending);
          expect(reply.state).toBe("delivered");
          const postedFinances = await finances();
          const transactionIds = await service.transactionIds(reply.id);
          expect(await service.dispatch(pending)).toEqual(reply);
          expect(await service.transactionIds(reply.id)).toEqual(
            transactionIds,
          );
          expect(await finances()).toEqual(postedFinances);
          expect(external).toHaveBeenCalledTimes(1);
          const view = await customerWorkForThread({
            ...customerSdk,
            threadId: initial.threadId,
          });
          expect(
            view.messages.filter((row) => row.body.includes("lithium-ion")),
          ).toHaveLength(1);
          const report = await providerConnections(sdk);
          const personal = report.connections.find(
            ({ id }) => id === connected.id,
          );
          if (!personal) throw new Error("Missing agent provider connection");
          expect(personal.subjectId).toBe(employee.data.id);
          expect(JSON.stringify(report)).not.toContain(credential);
          expect(
            (await app.request(url, options)).headers.get("Cache-Control"),
          ).toBe("private, no-store");
          const held = report.operations.find(
            (op) =>
              op.kind === "reserve" &&
              op.providerWork?.executionId === reply.id,
          );
          await expect(service.findExecution(reply.id)).resolves.toMatchObject({
            executorId: employee.data.id,
            providerMode: "identity",
            providerConnectionId: personal.id,
            providerIdentityId: personal.identityId,
            credentialVersion: personal.version,
            provider,
            model,
            terms: {
              settlementCurrency: "usd",
              settlementPolicy: "actual-usd",
            },
          });
          const [customerCharge] = await service.transactionLinks.find({
            params: {
              filters: {
                and: [
                  { column: "executionId", method: "eq", value: reply.id },
                  {
                    column: "variant",
                    method: "eq",
                    value: "customer-payment",
                  },
                ],
              },
            },
          });
          const zeroCharge =
            await service.modules.billing.transaction.findByIdReceipt({
              id: customerCharge.billingModuleTransactionId,
            });
          expect(zeroCharge?.kind).toBe("charge");
          expect(Number(zeroCharge?.amount)).toBe(0);
          const transfers = report.operations.filter(
            (op) => op.kind === "transfer" && op.reservationId === held?.id,
          );
          expect(held?.providerWork).toMatchObject({
            executorId: employee.data.id,
            connectionId: personal.id,
            provider,
            providerSettlement: "external",
            executionId: reply.id,
            stepKey: "reply",
            eventId: pending.eventId,
            state: "delivered",
            basis: provider === "openrouter" ? "provider" : "rate-card",
          });
          expect(transfers).toHaveLength(1);
          expect(transactionIds.get("reservation")).toBe(held?.id);
          const payout = transfers[0];
          expect(payout).toMatchObject({
            id: transactionIds.get("payout"),
            recipientId: employee.data.id,
            senderId: null,
            senderWalletId: storeWallet,
          });
          const charge = new Decimal(
            provider === "openrouter" ? "0.001" : "0.00012",
          );
          expect(new Decimal(payout.amount).eq(charge)).toBe(true);
          const [storeBalance, customerBalance, agentBalance] =
            postedFinances.balances.map((amount) => new Decimal(amount));
          expect(customerBalance.isZero()).toBe(true);
          expect(agentBalance.eq(charge)).toBe(true);
          expect(storeBalance.eq(new Decimal(20).minus(charge))).toBe(true);
          const second = await workRequest("One more question");
          external.mockRejectedValueOnce(new Error("Transport interrupted"));
          const unknown = await service.dispatch(second);
          expect(unknown.state).toBe("unknown");
          expect(await service.dispatch(second)).toEqual(unknown);
          // An archived connection belongs to a different Subject than the assigned employee.
          const technical = await rbac.subject.create({
            data: { variant: "provider-agent" },
          });
          const [oldIdentity] = await tx
            .insert(Identity)
            .values({ provider, usage: "outbound_api" })
            .returning({ id: Identity.id });
          const oldConnection = {
            id: randomUUID(),
            variant: "provider-connection-history",
            subjectId: technical.id,
            identityId: oldIdentity.id,
            version: randomUUID(),
            externalAccount: "archived-provider-account",
            label: "Archived provider",
            active: false,
          };
          await tx.insert(SubjectIdentity).values(oldConnection);
          const post = ({
            operation,
            connectionId,
            executionId,
            taskId,
            storeId: targetStoreId,
            ...data
          }: {
            operation: string;
            connectionId: string;
            executionId?: string;
            taskId?: string;
            storeId: string;
            [key: string]: unknown;
          }) => {
            const resource = `${url.replace(storeId, targetStoreId)}/${connectionId}/executions/${executionId || "missing"}`;
            const action =
              operation === "fund"
                ? `tasks/${taskId}/advances`
                : "reconciliation";
            return app.request(`${resource}/${action}`, {
              ...options,
              method: "POST",
              headers: {
                ...options.headers,
                "content-type": "application/json",
              },
              body: JSON.stringify({ data }),
            });
          };
          const otherStore = await ecommerce.store.create({ data: {} });
          await rbac.subjectsToEcommerceModuleStores.create({
            data: {
              subjectId: owner.id,
              ecommerceModuleStoreId: otherStore.id,
              variant: "owner",
            },
          });
          const heldUnknown = (await providerConnections(sdk)).operations.find(
            (row) => row.providerWork?.executionId === unknown.id,
          );
          if (!heldUnknown)
            throw new Error("Missing unknown execution reservation");
          expect(heldUnknown.providerWork?.reconcileRequested).toBeFalsy();
          const heldFinances = await finances();
          const ledger = rbac.subject.workLedger;
          const originalReservation = {
            storeId,
            taskId: task.id,
            executionId: unknown.id,
            eventId: second.eventId,
            actorId: heldUnknown.actorId,
            senderId: heldUnknown.senderId,
            recipientId: heldUnknown.recipientId,
            currencyId,
            operationKey: heldUnknown.operationKey,
            purpose: heldUnknown.purpose,
            amount: heldUnknown.amount,
            workFunding: heldUnknown.workFunding ?? undefined,
          };
          await expect(
            ledger.reserve(originalReservation),
          ).resolves.toMatchObject({
            id: heldUnknown.id,
          });
          await expect(
            ledger.reserve({
              ...originalReservation,
              eventId: pending.eventId,
            }),
          ).rejects.toThrow("The reservation differs from its execution");
          await expect(
            ledger.reserve({ ...originalReservation, executionId: reply.id }),
          ).rejects.toThrow("The reservation differs from its execution");
          expect(await finances()).toEqual(heldFinances);

          for (const command of [
            {
              operation: "fund",
              taskId: task.id,
              currencyId,
              amount: "0.00000001",
              operationKey: randomUUID(),
            },
            { operation: "reconcile" },
          ]) {
            for (const scope of [
              {
                reservationId: heldUnknown.id,
                connectionId: personal.id,
                storeId,
              },
              {
                executionId: heldUnknown.id,
                connectionId: personal.id,
                storeId,
              },
              {
                executionId: unknown.id,
                connectionId: oldConnection.id,
                storeId,
              },
              {
                executionId: unknown.id,
                connectionId: personal.id,
                storeId: otherStore.id,
              },
              { connectionId: oldConnection.id, storeId },
            ]) {
              const response = await post({ ...command, ...scope });
              expect(response.status).toBeGreaterThanOrEqual(400);
              expect(response.status).toBeLessThan(500);
            }
          }
          const externalAdvance = await post({
            operation: "fund",
            storeId,
            taskId: task.id,
            connectionId: personal.id,
            executionId: unknown.id,
            currencyId,
            amount: "0.00000001",
            operationKey: randomUUID(),
          });
          expect(externalAdvance.status).toBe(409);
          expect(await finances()).toEqual(heldFinances);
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
          const statement = await reconcileStoreProvider({
            ...sdk,
            connectionId: connected.id,
            executionId: unknown.id,
            data: { resolution },
          });
          expect(statement.id).toBe(heldUnknown.id);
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
          const resolvedFinances = await finances();
          const additionalCost = provider === "openai" ? "0" : "0.0004";
          const expectedCost = charge.plus(additionalCost);
          const [resolvedStore, resolvedCustomer, resolvedAgent] =
            resolvedFinances.balances.map((amount) => new Decimal(amount));
          expect(resolvedStore.eq(new Decimal(20).minus(expectedCost))).toBe(
            true,
          );
          expect(resolvedCustomer.isZero()).toBe(true);
          expect(resolvedAgent.eq(expectedCost)).toBe(true);
          await service.reconcile(30, storeId);
          expect(await finances()).toEqual(resolvedFinances);
          expect(external).toHaveBeenCalledTimes(2);
          const historicFunnel = await ecommerce.storesToCrmModuleFunnels.save({
            storeId,
            name: "Store-funded provider work",
            kind: "consultation",
            definition: {
              initialStageId: "prepare",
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
              providerConnectionId: oldConnection.id,
              providerIdentityId: oldConnection.identityId,
              credentialVersion: oldConnection.version,
              provider,
              externalAccount: oldConnection.externalAccount,
              model,
              terms,
              currencyId,
              maximum: "1",
              state: "reserved",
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
          const providerWallet = await open(technical.id);
          const historicFinances = await finances();
          await expect(
            ledger.reserve({
              storeId,
              taskId: historicTask.id,
              actorId: owner.id,
              senderId: owner.id,
              recipientId: employee.data.id,
              currencyId,
              executionId: historic.id,
              eventId: historicEvent.id,
              operationKey: `work:${historic.id}`,
              purpose: "agent-work",
              amount: "1",
              budget: "20",
              workFunding: {
                payer: "store-owner",
                payerWalletId: storeWallet,
                recipientWalletId: agentWallet,
                provider: { subjectId: technical.id, walletId: providerWallet },
                precision: currencyPrecision(usd),
              },
            }),
          ).rejects.toThrow(/(execution|provider connection)/i);
          expect(await service.transactionIds(historic.id)).toEqual(new Map());
          expect(await finances()).toEqual(historicFinances);
          if (provider === "openrouter") {
            const event = await workRequest(
              "Check a generation with delayed usage",
            );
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
              expect(
                new Headers(init?.headers).get("authorization") ===
                  `Bearer ${credential}`,
              ).toBe(true);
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
          await revokeStoreProvider({
            ...sdk,
            agentSubjectId: personal.subjectId,
            connectionId: personal.id,
            expectedVersion: personal.version,
          });
          const revoked = (await providerConnections(sdk)).connections.find(
            (connection) => connection.id === personal.id,
          );
          expect(revoked?.active).toBe(false);
          expect(revoked?.version).not.toBe(personal.version);
          const blocked = await workRequest(
            "Can you check this after key revocation?",
          );
          const beforeRevokedWork = await finances();
          const calls = external.mock.calls.length;
          await service.dispatch(blocked);
          const blockedView = await customerWorkForThread({
            ...customerSdk,
            threadId: initial.threadId,
          });
          expect(
            blockedView.messages.filter((row) =>
              row.body.includes("Для этого агента не настроен ключ провайдера"),
            ),
          ).toHaveLength(1);
          expect(await finances()).toEqual(beforeRevokedWork);
          expect(external).toHaveBeenCalledTimes(calls);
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
