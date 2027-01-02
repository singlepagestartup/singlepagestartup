import { connectAgentProvider } from "../../../test-utils/agent-provider";
import { workAccounts } from "../../../test-utils/work-accounts";
import { randomUUID } from "node:crypto";
import Decimal from "decimal.js";
import { withConsistencyDatabase } from "@sps/shared-backend-api";
import { createScenarioAssembly } from "../../../test-utils/assembly";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { createService } from "@sps/rbac/models/execution/backend/app/api/src/lib/bootstrap";
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER } from "@sps/shared-utils";
import { loadScenarioEnv } from "../../issue-154/test-utils/env";

loadScenarioEnv();
const rollback = new Error("Rollback stage pricing fixtures");
const credential = "stage-pricing-employee-key";
afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) {
    kv.client.disconnect();
  }
});

it.each([
  { balance: "4", actualBill: false },
  { balance: "1", actualBill: true },
])(
  "the store funds an agent consultation with USD balance $balance",
  async ({ balance, actualBill }) => {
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
        expect(
          new Headers(options?.headers).get("authorization") ===
            `Bearer ${credential}`,
        ).toBe(true);
        return reply();
      });
    try {
      await getDrizzle({}).transaction((tx) =>
        withConsistencyDatabase(tx, async () => {
          const worker = createService(createScenarioAssembly());
          const { rbac, billing, ecommerce } = worker.modules;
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
          const {
            usd,
            open: createAccount,
            storeWallet,
          } = await workAccounts(rbac.subject, store.id, owner.id);
          expect(usd.minorUnitDigits).toBe(8);
          const buyerWallet = await createAccount(buyer.id);
          const product = await ecommerce.product.create({ data: {} });
          const offer = await ecommerce.storesToProducts.create({
            data: {
              storeId: store.id,
              productId: product.id,
              sku: randomUUID(),
            },
          });
          const expert =
            await rbac.subject.ecommerceModuleStoreFindByIdEmployeeCreate.execute(
              owner.id,
              {
                storeId: store.id,
                name: "Store specialist",
                operationKey: randomUUID(),
              },
            );
          if (expert.kind !== "create-employee") {
            throw new Error("Expected a store employee");
          }
          const selectAgentWallet = async (walletId?: string) => {
            const result =
              await rbac.subject.ecommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdate.execute(
                owner.id,
                {
                  storeId: store.id,
                  subjectId: expert.data.id,
                  walletId,
                },
              );
            if (result.kind !== "set-employee-work-wallet")
              throw new Error("No assigned agent USD wallet");
            return result.data.walletId;
          };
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
          };
          await ecommerce.storesToCrmModuleFunnels.save({
            storeId: store.id,
            name: "Offer advice",
            kind: "consultation",
            definition: { initialStageId: "reply", stages: [stage] },
          });
          if (balance !== "0") {
            await billing.walletsToCurrencies.applyDelta(
              storeWallet,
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
          const scope = { storeId: store.id, taskId: initial.taskId };
          const askQuestion = async (text: string) => {
            const posted = await work.execute(buyer.id, {
              ...scope,
              operation: "message",
              text,
              operationKey: randomUUID(),
            });
            const question = posted.messages.find((it) => it.body === text);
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
            return event;
          };
          const unavailable = await askQuestion("Can you work without a key?");
          const operations = () =>
            rbac.subject.providerConnections
              .list(owner.id, store.id)
              .then((report) => report.operations);
          const before = await operations();
          const beforeCalls = http.mock.calls.length;
          await expect(worker.dispatch(unavailable)).resolves.toEqual({
            id: unavailable.eventId,
            state: "delivered",
          });
          const conversation = await work.viewForThread(
            buyer.id,
            initial.threadId,
          );
          expect(conversation?.messages.map((entry) => entry.body)).toContain(
            "Для этого агента не настроен ключ провайдера. Обратитесь к владельцу магазина.",
          );
          expect(await operations()).toEqual(before);
          expect(http.mock.calls).toHaveLength(beforeCalls);
          await connectAgentProvider(
            rbac.subject,
            owner.id,
            store.id,
            expert.data.id,
            credential,
          );
          const payout = await rbac.subject.workPayment.agentPayoutOptions(
            store.id,
            expert.data.id,
          );
          if (!payout?.selectedWalletId)
            throw new Error("Missing initial payout account");
          const assignments = ecommerce.storesToBillingModuleWallets;
          const [service] = await assignments.current({
            walletId: payout.selectedWalletId,
            role: "servicing",
          });
          await assignments.endAssignment({ id: service.id });
          const event = await askQuestion("Product details?");
          await expect(worker.dispatch(event)).rejects.toThrow(
            "Select one account for the assigned agent at the store’s bank",
          );
          expect(reply).not.toHaveBeenCalled();
          expect(
            await billing.walletsToCurrencies.total(storeWallet, usd.id),
          ).toBe(balance);
          await expect(selectAgentWallet(buyerWallet)).rejects.toThrow(
            "owned by this agent",
          );
          await expect(
            rbac.subject.ecommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdate.execute(
              buyer.id,
              {
                storeId: store.id,
                subjectId: expert.data.id,
              },
            ),
          ).rejects.toThrow("Permission error");
          const one = await createAccount(expert.data.id);
          const two = await createAccount(expert.data.id);
          await expect(worker.dispatch(event)).rejects.toThrow(
            "Select one account for the assigned agent at the store’s bank",
          );
          const agentWallet = await selectAgentWallet(two);
          expect(await billing.walletsToCurrencies.total(one, usd.id)).toBe(
            "0",
          );
          if (actualBill) {
            await expect(worker.dispatch(event)).resolves.toMatchObject({
              state: "awaiting-funds",
            });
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
              storeWallet,
              usd.id,
              "2",
            );
          }
          const first = await worker.dispatch(event);
          expect(first.state).toBe("delivered");
          expect(await worker.dispatch(event)).toEqual(first);
          expect(reply).toHaveBeenCalledTimes(1);
          const links = await worker.transactionIds(first.id);
          const reservationId = links.get("reservation");
          expect(reservationId).toBeDefined();
          expect(
            await rbac.subject.workLedger.reservationById(
              store.id,
              reservationId!,
            ),
          ).toMatchObject({ senderId: null, senderWalletId: storeWallet });
          const charges = (
            await rbac.subject.providerConnections.list(owner.id, store.id)
          ).operations.filter((row) => row.kind === "transfer");
          const cost = actualBill ? "1.601" : "0.0018";
          expect(charges).toHaveLength(1);
          expect(charges[0]).toMatchObject({
            senderId: null,
            senderWalletId: storeWallet,
            recipientId: expert.data.id,
          });
          expect(new Decimal(charges[0].amount).eq(cost)).toBe(true);
          expect(
            await billing.walletsToCurrencies.total(agentWallet!, usd.id),
          ).toBe(cost);
          expect(
            await billing.walletsToCurrencies.total(buyerWallet, usd.id),
          ).toBe("0");
          expect(
            new Decimal(
              await billing.walletsToCurrencies.total(storeWallet, usd.id),
            ).eq(new Decimal(balance).plus(actualBill ? 2 : 0).minus(cost)),
          ).toBe(true);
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
