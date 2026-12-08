import { workAccounts } from "../../test-utils/work-accounts";
import { randomUUID } from "node:crypto";
import Decimal from "decimal.js";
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
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER } from "@sps/shared-utils";
import { loadScenarioEnv } from "../issue-154/test-utils/env";

loadScenarioEnv();
const rollback = new Error("Rollback stage pricing fixtures");
const originalKey = process.env.OPEN_AI_API_KEY;
afterAll(async () => {
  if (originalKey === undefined) {
    delete process.env.OPEN_AI_API_KEY;
  } else {
    process.env.OPEN_AI_API_KEY = originalKey;
  }
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) {
    kv.client.disconnect();
  }
});

it.each([
  { multiplier: "2", runLimit: "1.50", balance: "100", allowed: true },
  { multiplier: "1.2", runLimit: "1.50", balance: "100", allowed: true },
  {
    multiplier: "2",
    runLimit: "1.50",
    balance: "50",
    allowed: true,
    changeRecipient: true,
  },
  { multiplier: "0", runLimit: "0", balance: "0", allowed: false },
  { multiplier: "2", runLimit: "0.00001", balance: "100", allowed: false },
  { multiplier: "2", runLimit: "1.50", balance: "0", allowed: false },
  {
    multiplier: "1",
    runLimit: "0.75",
    balance: "1",
    allowed: true,
    storeFunded: true,
  },
  {
    multiplier: "1",
    runLimit: undefined,
    balance: "1",
    allowed: true,
    storeFunded: true,
    actualBill: true,
  },
])(
  "bills one reply at coefficient $multiplier, request limit $runLimit and balance $balance",
  async ({
    multiplier,
    runLimit,
    balance,
    allowed,
    changeRecipient = false,
    storeFunded = false,
    actualBill = false,
  }) => {
    const paid = multiplier !== "0";
    const reply = jest.fn(() =>
      Response.json({
        id: "test-receipt",
        choices: [{ message: { content: "Answer from the assistant." } }],
        usage: {
          prompt_tokens: actualBill ? 200000 : 100,
          completion_tokens: 25,
        },
      }),
    );
    const http = jest
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (url, options) => {
        if (String(url) === "https://api.openai.com/v1/responses") {
          const payload = JSON.parse(String(options?.body));
          expect(
            payload.tools.map(({ name }: { name: string }) => name),
          ).toEqual(["remember"]);
          return Response.json({
            id: "memory-classification",
            status: "completed",
            output: [
              {
                type: "message",
                content: [{ type: "output_text", text: "No note." }],
              },
            ],
            usage: { input_tokens: 20, output_tokens: 3 },
          });
        }
        expect(String(url)).toBe("https://api.openai.com/v1/chat/completions");
        return reply();
      });
    try {
      process.env.OPEN_AI_API_KEY = "synthetic-only";
      await getDrizzle({}).transaction((tx) =>
        withConsistencyDatabase(tx, async () => {
          const worker = createService(createAppAssembly());
          const { rbac, billing, ecommerce, crm } = worker.modules;
          const buyer = await rbac.subject.create({ data: {} });
          const owner = await rbac.subject.create({ data: {} });
          const identity = await rbac.identity.create({
            data: {
              provider: "email_and_password",
              email: buyer.id + "@example.invalid",
            },
          });
          await rbac.subjectsToIdentities.create({
            data: { subjectId: buyer.id, identityId: identity.id },
          });
          const store = await ecommerce.store.create({ data: {} });
          await rbac.subjectsToEcommerceModuleStores.create({
            data: {
              subjectId: owner.id,
              ecommerceModuleStoreId: store.id,
              variant: "owner",
            },
          });
          if (storeFunded)
            await rbac.subjectsToEcommerceModuleStores.create({
              data: {
                subjectId: buyer.id,
                ecommerceModuleStoreId: store.id,
                variant: "crm-worker",
              },
            });
          const {
            usd,
            open: createAccount,
            storeWallet,
          } = await workAccounts(rbac.subject, store.id, owner.id);
          expect(usd.minorUnitDigits).toBe(8);
          const buyerWallet = await createAccount(buyer.id);
          const payer = storeFunded ? owner.id : buyer.id;
          const payerWallet = storeFunded ? storeWallet : buyerWallet;
          const product = await ecommerce.product.create({ data: {} });
          const offer = await ecommerce.storesToProducts.create({
            data: {
              storeId: store.id,
              productId: product.id,
              sku: randomUUID(),
            },
          });
          const expert = await rbac.subject.crmWorkspace.execute(owner.id, {
            kind: "create-employee",
            employee: {
              storeId: store.id,
              name: "Store specialist",
              operationKey: randomUUID(),
            },
          });
          if (expert.kind !== "create-employee") {
            throw new Error("Expected a store employee");
          }
          let agentWallet: string | undefined;
          const selectAgentWallet = async (walletId?: string) => {
            const result = await rbac.subject.crmWorkspace.execute(owner.id, {
              kind: "set-employee-work-wallet",
              employee: {
                storeId: store.id,
                subjectId: expert.data.id,
                walletId,
              },
            });
            if (result.kind !== "set-employee-work-wallet")
              throw new Error("No assigned agent USD wallet");
            return result.data.walletId;
          };
          if (!storeFunded) agentWallet = await selectAgentWallet();
          await rbac.subjectsToEcommerceModuleProducts.create({
            data: {
              subjectId: expert.data.id,
              ecommerceModuleProductId: product.id,
              variant: "store-expert",
            },
          });
          const stage = {
            defaultAssigneeSubjectId: expert.data.id,
            id: "reply",
            name: "Reply",
            instruction: "Answer the question",
            actions: [],
            workFunding: {
              ...(storeFunded
                ? { payerSubjectId: owner.id }
                : { payer: "customer" as const, multiplier }),
              currencyId: usd.id,
              ...(runLimit !== undefined && {
                maxStageAmount: runLimit,
                maxRunAmount: runLimit,
              }),
            },
          };
          await crm.funnel.save({
            storeId: store.id,
            name: "Offer advice",
            kind: "consultation",
            definition: { initialStageId: "reply", stages: [stage] },
            bindings: { offerIds: [offer.id] },
          });
          if (balance !== "0") {
            await billing.walletsToCurrencies.applyDelta(
              payerWallet,
              usd.id,
              balance,
            );
          }
          const work = rbac.subject.customerWork;
          const initial = await work.execute(buyer.id, {
            operation: "ask",
            storeId: store.id,
            offerId: offer.id,
            productId: product.id,
            operationKey: randomUUID(),
          });
          const order =
            multiplier === "1.2"
              ? await ecommerce.order.create({ data: {} })
              : undefined;
          if (order)
            await crm.tasksToEcommerceModuleOrders.create({
              data: { orderId: order.id, taskId: initial.taskId },
            });
          const scope = { storeId: store.id, taskId: initial.taskId };
          const quote = await work.view(buyer.id, scope);
          if (paid && !storeFunded) {
            expect(quote.price?.rates[0]).toMatchObject({
              settlementCurrency: "usd",
              workMultiplier: multiplier,
            });
            if (!quote.price) {
              throw new Error("Missing customer quote");
            }
            expect(quote.ratePromptMessageId).toBeDefined();
            await expect(
              work.execute(buyer.id, {
                ...scope,
                operation: "approve-budget",
                walletId: storeWallet,
                priceKey: quote.price.key,
                operationKey: randomUUID(),
              }),
            ).rejects.toThrow("Select an eligible USD account");
            expect(quote.requiredMaximum).toBeUndefined();
            await expect(
              work.execute(buyer.id, {
                ...scope,
                operation: "approve-budget",
                maximum: "100",
                priceKey: quote.price.key,
                operationKey: randomUUID(),
              }),
            ).rejects.toThrow("Reload the current work price");
            const approvalText = "I approve the rate";
            const approved = await work.execute(buyer.id, {
              ...scope,
              operation: "message",
              text: approvalText,
              operationKey: randomUUID(),
            });
            expect(approved.messages).toEqual(
              expect.arrayContaining([
                expect.objectContaining({ body: approvalText }),
              ]),
            );
            expect(approved.ratePromptMessageId).toBeUndefined();
            if (changeRecipient) {
              await ecommerce.storesToBillingModuleWallets.assign({
                storeId: store.id,
                walletId: await createAccount(owner.id),
                currencyId: usd.id,
                role: "revenue",
              });
              const changed = await work.view(buyer.id, scope);
              expect(changed.ratePromptMessageId).toBe(
                quote.ratePromptMessageId,
              );
              expect(
                await billing.walletsToCurrencies.total(buyerWallet, usd.id),
              ).toBe(balance);
              throw rollback;
            }
          } else {
            expect(quote.price).toBeUndefined();
          }
          const posted = await work.execute(buyer.id, {
            ...scope,
            operation: "message",
            text: "Product details?",
            operationKey: randomUUID(),
          });
          const question = posted.messages.find(
            (it) => it.body === "Product details?",
          );
          if (!question) {
            throw new Error("Missing question");
          }
          const event = await work.pendingForMessage({
            threadId: posted.threadId,
            messageId: question.id,
          });
          if (!event) {
            throw new Error("Missing work event");
          }
          if (!allowed) {
            await expect(worker.dispatch(event)).rejects.toThrow(
              /Payment required/,
            );
            expect(reply).not.toHaveBeenCalled();
            expect(
              (await rbac.subject.providerConnections.list(owner.id, store.id))
                .operations,
            ).toHaveLength(0);
            throw rollback;
          }
          if (storeFunded) {
            await expect(worker.dispatch(event)).rejects.toThrow(
              "Select one bank-serviced USD account",
            );
            expect(reply).not.toHaveBeenCalled();
            expect(
              await billing.walletsToCurrencies.total(payerWallet, usd.id),
            ).toBe(balance);
            await expect(selectAgentWallet(buyerWallet)).rejects.toThrow(
              "owned by this agent",
            );
            await expect(
              rbac.subject.crmWorkspace.execute(buyer.id, {
                kind: "set-employee-work-wallet",
                employee: { storeId: store.id, subjectId: expert.data.id },
              }),
            ).rejects.toThrow("Store ownership");
            const one = await createAccount(expert.data.id);
            const two = await createAccount(expert.data.id);
            await expect(worker.dispatch(event)).rejects.toThrow(
              "Select one bank-serviced USD account",
            );
            agentWallet = await selectAgentWallet(two);
            expect(await billing.walletsToCurrencies.total(one, usd.id)).toBe(
              "0",
            );
          }
          if (actualBill) {
            await expect(worker.dispatch(event)).rejects.toThrow(
              /Insufficient|insufficient/,
            );
            const executions = (
              await worker.findForTask({ taskId: event.taskId })
            ).filter(({ eventId }) => eventId === event.eventId);
            expect(executions).toHaveLength(1);
            expect(executions[0].state).toBe("received");
            expect(executions[0].terms.maxCostUsd).toBeUndefined();
            expect(executions[0].terms.settlementPolicy).toBe("actual-usd");
            expect(new Decimal(executions[0].maximum).lt(1)).toBe(true);
            expect(reply).toHaveBeenCalledTimes(1);
            expect(
              await billing.walletsToCurrencies.total(agentWallet!, usd.id),
            ).toBe("0");
            await billing.walletsToCurrencies.applyDelta(
              payerWallet,
              usd.id,
              "2",
            );
          }
          const first = await worker.dispatch(event);
          expect(first.state).toBe("delivered");
          expect(await worker.dispatch(event)).toEqual(first);
          expect(reply).toHaveBeenCalledTimes(1);
          const execution = await worker.findExecution(first.id);
          const reservationId = (await worker.transactionIds(first.id)).get(
            "reservation",
          );
          if (paid) {
            expect(reservationId).toBeDefined();
            expect(
              await rbac.subject.workLedger.reservationById(
                store.id,
                reservationId!,
              ),
            ).toMatchObject({
              senderId: payer,
            });
          }
          const charges = (
            await rbac.subject.providerConnections.list(owner.id, store.id)
          ).operations.filter((it) => it.kind === "transfer");
          const feeUsd = actualBill ? "1.601" : "0.0018";
          const expected = new Decimal(feeUsd).times(multiplier);
          expect(charges).toHaveLength(paid ? (storeFunded ? 1 : 2) : 0);
          if (paid) {
            const payee = storeFunded ? expert.data.id : owner.id;
            const payment = charges.find(
              (row) => row.senderId === payer && row.recipientId === payee,
            );
            expect(
              payment && new Decimal(payment.amount).equals(expected),
            ).toBe(true);
            expect(payment?.actorId).toBe(buyer.id);
            expect(
              await billing.walletsToCurrencies.total(agentWallet!, usd.id),
            ).toBe(feeUsd);
            if (!storeFunded) {
              const fee = charges.find(
                (row) =>
                  row.senderId === owner.id &&
                  row.recipientId === expert.data.id,
              );
              expect(fee && new Decimal(fee.amount).equals("0.0018")).toBe(
                true,
              );
              expect(
                await billing.walletsToCurrencies.total(storeWallet, usd.id),
              ).toBe(expected.minus("0.0018").toFixed());
            } else {
              expect(
                await billing.walletsToCurrencies.total(buyerWallet, usd.id),
              ).toBe("0");
            }
            if (order) {
              const history = await ecommerce.order.walletSettlement.history({
                orderId: order.id,
                sellerStoreId: store.id,
                includeExpenses: true,
                permittedWorkReceiptIds: charges.map((row) => row.id),
              });
              expect(
                history.items
                  .filter((item) => item.purpose === "purchase")
                  .map((row) => row.amount),
              ).toEqual([expected.toFixed()]);
              expect(
                history.items
                  .filter((item) => item.purpose === "work-expense")
                  .map((row) => row.amount),
              ).toEqual(["0.0018"]);
              expect(history.totals[usd.id]).toMatchObject({
                paid: "0.00216",
                expenses: "0.0018",
                refunded: "0",
              });
              expect(
                history.items.some((row) => row.purpose === "refund"),
              ).toBe(false);
            }
            expect(
              new Decimal(
                await billing.walletsToCurrencies.total(payerWallet, usd.id),
              ).equals(
                new Decimal(balance).plus(actualBill ? 2 : 0).minus(expected),
              ),
            ).toBe(true);
          } else {
            expect((await worker.transactionIds(first.id)).has("payout")).toBe(
              false,
            );
            expect(execution?.terms.workMultiplier).toBe("0");
          }
          throw rollback;
        }),
      );
      throw new Error("Expected rollback");
    } catch (err) {
      if (err !== rollback) {
        throw err;
      }
    } finally {
      http.mockRestore();
    }
  },
);
