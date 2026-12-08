import { randomUUID } from "node:crypto";
import Decimal from "decimal.js";
import {
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { customerWorkReplyFailureNoticeKey } from "@sps/rbac/models/subject/sdk/model";
import { Provider as KvProvider } from "@sps/providers-kv";
import { createService } from "@sps/rbac/models/execution/backend/app/api/src/lib/bootstrap";
import { KV_PROVIDER } from "@sps/shared-utils";
import { workAccounts } from "../../test-utils/work-accounts";

const rollback = new Error("Rollback metered brief fixture");
const formula = "provider_usd * (1 + work_markup_percent / 100)";
const pdfReply = "The first business brief is attached.";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

it.each(["funded", "primary", "insufficient", "missing", "direct"] as const)(
  "handles the first text request for a USD brief (%s)",
  async (balance) => {
    const previousKey = process.env.OPEN_AI_API_KEY;
    process.env.OPEN_AI_API_KEY = "offline-metered-brief";
    const briefRequest =
      "My company builds websites. Please start my business brief.";
    let verifyProviderHold: (() => Promise<void>) | undefined;
    const provider = jest
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (url, options) => {
        expect(String(url)).toBe("https://api.openai.com/v1/chat/completions");
        const request = JSON.parse(String(options?.body));
        const context = JSON.stringify(request.messages);
        const isPdf = context.includes("requested PDF content");
        let content = "Tell me about your business and the brief you need.";
        if (
          context.includes("Decide whether the current CRM stage condition")
        ) {
          content = JSON.stringify({
            complete:
              context.includes(briefRequest) && !context.includes(pdfReply),
          });
        } else if (isPdf) {
          expect(request.model).toBe("gpt-6.2-astra");
          await verifyProviderHold?.();
          content = JSON.stringify({
            reply: pdfReply,
            artifactText:
              "Business brief\nGoal: open a new store.\nOpen question: what is the budget?",
            actionId: null,
          });
        }
        return Response.json({
          id: randomUUID(),
          choices: [{ message: { content } }],
          usage: { prompt_tokens: 1000, completion_tokens: 500 },
        });
      });
    try {
      await withConsistencyTransaction(getDrizzle({}), async () => {
        const worker = createService(createAppAssembly());
        const { billing, crm, ecommerce, fileStorage, rbac } = worker.modules;
        const subject = rbac.subject;
        const [owner, buyer] = [
          await subject.create({ data: {} }),
          await subject.create({ data: {} }),
        ];
        const identity = await rbac.identity.create({
          data: {
            provider: "email_and_password",
            email: `${buyer.id}@example.invalid`,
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
        const { open, usd, storeWallet, bank } = await workAccounts(
          subject,
          store.id,
          owner.id,
        );
        const selectedWallet =
          await subject.module.subjectsToBillingModuleWallets.ensureDefaultWallet(
            buyer.id,
          );
        await billing.wallet.updateCurrencyPolicy(selectedWallet, "single", [
          usd.id,
        ]);
        const alternateWallet =
          balance === "primary" ? await open(buyer.id) : undefined;
        if (balance !== "missing") {
          await ecommerce.storesToBillingModuleWallets.assign({
            storeId: bank.id,
            walletId: selectedWallet,
            role: "servicing",
          });
        }
        await billing.walletsToCurrencies.applyDelta(storeWallet, usd.id, "10");
        if (alternateWallet) {
          await billing.walletsToCurrencies.applyDelta(
            alternateWallet,
            usd.id,
            "10",
          );
        }
        if (balance !== "insufficient" && balance !== "missing") {
          await billing.walletsToCurrencies.applyDelta(
            selectedWallet,
            usd.id,
            "10",
          );
        }
        const createEmployee = async (name: string) => {
          const result = await subject.crmWorkspace.execute(owner.id, {
            kind: "create-employee",
            employee: { storeId: store.id, name, operationKey: randomUUID() },
          });
          if (result.kind !== "create-employee")
            throw new Error("Expected a store employee");
          return { id: result.data.id, wallet: await open(result.data.id) };
        };
        const intakeEmployee = await createEmployee("Terms specialist");
        const workEmployee = await createEmployee("Brief specialist");

        const catalog = subject.ecommerceCatalog;
        await catalog.setAttribute({
          subjectId: owner.id,
          data: {
            owner: { type: "store", id: store.id },
            key: "work_markup_percent",
            field: "number",
            number: "100",
          },
        });
        const { product, offer } = await catalog.createOffer({
          subjectId: owner.id,
          data: {
            storeId: store.id,
            product: {
              title: { en: "Metered business brief" },
              kind: "service",
              singleUnitPerOrder: true,
            },
            settings: { standalone: true },
            prices: [{ currencyId: usd.id, amount: "0" }],
          },
        });
        await catalog.setAttribute({
          subjectId: owner.id,
          data: {
            owner: { type: "product", id: product.id },
            key: "work_request_reserve_usd",
            field: "number",
            number: "2",
          },
        });
        await catalog.setAttribute({
          subjectId: owner.id,
          data: {
            owner: { type: "offer", id: offer.id },
            key: "price_formula",
            field: "formula",
            formula,
          },
        });
        await crm.funnel.save({
          storeId: store.id,
          name: "Metered business brief",
          kind: "individual-service",
          bindings: { offerIds: [offer.id] },
          definition: {
            progression: "linear",
            initialStageId: balance === "direct" ? "work" : "terms",
            stages: [
              ...(balance === "direct"
                ? []
                : [
                    {
                      id: "terms",
                      name: "Terms",
                      output: "chat" as const,
                      defaultAssigneeSubjectId: intakeEmployee.id,
                      instruction:
                        "Answer questions about the offer and ask what brief the customer needs.",
                      evidenceInstruction:
                        "The customer described their business or asked to start the brief.",
                      workFunding: {
                        payerSubjectId: owner.id,
                        currencyId: usd.id,
                      },
                      waiting: {
                        expectedEvent: "message" as const,
                        reminderSeconds: [],
                      },
                      actions: [],
                    },
                  ]),
              {
                id: "work",
                name: "Write the brief",
                output: "pdf",
                defaultAssigneeSubjectId: workEmployee.id,
                ...(balance !== "primary" && {
                  provider: {
                    modelId: "gpt-6.2-astra",
                    reasoning: "medium" as const,
                  },
                }),
                instruction:
                  "Prepare the first PDF brief using the information the customer sent.",
                workFunding: {
                  payer: "customer",
                  orderFormula: true,
                  currencyId: usd.id,
                },
                actions: [],
              },
            ],
          },
        });
        const work = subject.customerWork;
        const view = await work.execute(buyer.id, {
          operation: "add",
          storeId: store.id,
          productId: product.id,
          offerId: offer.id,
          operationKey: randomUUID(),
          selection: { billingModuleCurrencyId: usd.id },
        });
        if (!view.orderId) throw new Error("Expected a metered order");
        const scope = { storeId: store.id, taskId: view.taskId };
        const orderScope = {
          ...scope,
          orderId: view.orderId,
          customerId: buyer.id,
        };
        const orderWork = ecommerce.order.work;
        const walletBalance = (id: string) =>
          billing.walletsToCurrencies.total(id, usd.id);
        const starting = await walletBalance(selectedWallet);
        const order = await orderWork.findByOrder(view.orderId);
        expect(order).toMatchObject({
          orderId: view.orderId,
          taskId: view.taskId,
          paymentMode: "metered",
        });
        expect(orderWork.tariff(order)).toMatchObject({
          reserveUsd: "2",
          formula,
          inputs: { work_markup_percent: "100" },
        });
        expect(view.ratePromptMessageId).toBeUndefined();
        if (balance !== "direct") {
          expect(await crm.task.get(scope)).toMatchObject({
            stageId: "terms",
            status: "waiting",
            deadlineAt: null,
            nextActionAt: null,
          });
          const [greeting] = await work.listPendingWork({
            taskId: scope.taskId,
          });
          if (greeting)
            expect((await worker.dispatch(greeting)).state).toBe("delivered");

          const unrelated = "Which documents should I send?";
          const discussion = await work.execute(buyer.id, {
            ...scope,
            operation: "message",
            text: unrelated,
            operationKey: randomUUID(),
          });
          const question = discussion.messages.find(
            ({ body }) => body === unrelated,
          );
          if (!question)
            throw new Error("Expected the buyer question in the order chat");
          const asked = await work.pendingForMessage({
            threadId: view.threadId,
            messageId: question.id,
          });
          if (!asked)
            throw new Error(
              "Expected the terms worker to answer the buyer question",
            );
          expect((await worker.dispatch(asked)).state).toBe("delivered");
          expect(await crm.task.get(scope)).toMatchObject({
            stageId: "terms",
            assigneeId: intakeEmployee.id,
          });
          expect(
            await subject.workLedger.customerRequest(store.id, asked.eventId),
          ).toBeUndefined();
          expect(await walletBalance(selectedWallet)).toBe(starting);
        } else {
          expect((await crm.task.get(scope)).stageId).toBe("work");
        }

        const sendBrief = async (text: string) => {
          const sent = await work.execute(buyer.id, {
            ...scope,
            operation: "message",
            text,
            operationKey: randomUUID(),
          });
          const message = sent.messages.find(({ body }) => body === text);
          if (!message)
            throw new Error("Expected a brief request in the order chat");
          const pending = await work.pendingForMessage({
            threadId: view.threadId,
            messageId: message.id,
          });
          if (!pending)
            throw new Error("Expected work for the incoming message");
          return pending;
        };
        const request = await sendBrief(briefRequest);
        verifyProviderHold = async () => {
          const hold = await subject.workLedger.customerRequest(
            store.id,
            request.eventId,
          );
          expect(hold).toMatchObject({
            state: "held",
            workFunding: {
              orderId: view.orderId,
              payerWalletId: selectedWallet,
            },
          });
          expect(new Decimal(hold!.amount).eq(2)).toBe(true);
        };
        if (balance === "insufficient" || balance === "missing") {
          expect((await worker.dispatch(request)).state).toBe("failed");
          const [notice] = await worker.modules.social.message.find({
            params: {
              filters: {
                and: [
                  {
                    column: "workReplyKey",
                    method: "eq",
                    value: customerWorkReplyFailureNoticeKey(request.eventId),
                  },
                ],
              },
            },
          });
          expect(
            (await crm.tasksToStages.findById({ id: request.eventId }))
              ?.pending,
          ).toBe(false);
          expect(notice?.metadata).toMatchObject({
            customerWorkReplyFailure:
              balance === "missing" ? "wallet-unavailable" : "wallet-balance",
          });
          expect(await crm.task.get(scope)).toMatchObject({
            stageId: "work",
            assigneeId: workEmployee.id,
          });
          expect(
            new Decimal(await walletBalance(selectedWallet)).isZero(),
          ).toBe(true);
          const calls = provider.mock.calls.length;
          expect((await worker.dispatch(request)).state).toBe("failed");
          expect(provider).toHaveBeenCalledTimes(calls);
          expect(
            await ecommerce.ordersToBillingModuleTransactions.findAllocations({
              orderId: orderScope.orderId,
              variants: ["purchase"],
            }),
          ).toEqual([]);
          if (balance === "missing") {
            await ecommerce.storesToBillingModuleWallets.assign({
              storeId: bank.id,
              walletId: selectedWallet,
              role: "servicing",
            });
          }
          await billing.walletsToCurrencies.applyDelta(
            selectedWallet,
            usd.id,
            "10",
          );
          const resumed = await sendBrief(
            "I have funded the wallet. Please continue preparing my brief.",
          );
          verifyProviderHold = async () => {
            const hold = await subject.workLedger.customerRequest(
              store.id,
              resumed.eventId,
            );
            expect(hold?.state).toBe("held");
          };
          const delivered = await worker.dispatch(resumed);
          expect(delivered.state).toBe("delivered");
          expect(
            (await orderWork.findByOrder(view.orderId))?.sharedDocument
              ?.mimeType,
          ).toBe("application/pdf");
          expect(
            await ecommerce.ordersToBillingModuleTransactions.findAllocations({
              orderId: orderScope.orderId,
              variants: ["purchase"],
            }),
          ).toHaveLength(1);
          throw rollback;
        }
        const reply = await worker.dispatch(request);
        expect(reply.state).toBe("delivered");
        const execution = await worker.findExecution(reply.id);
        expect(execution).toMatchObject({
          stageId: "work",
          executorId: workEmployee.id,
          requesterId: buyer.id,
          result: { text: pdfReply, usage: { usd: "0.028" } },
        });
        const completed = await orderWork.findByOrder(view.orderId);
        const document = completed?.sharedDocument;
        expect(document).toMatchObject({
          stageId: "work",
          mimeType: "application/pdf",
          threadId: view.threadId,
        });
        if (!document)
          throw new Error("Expected the work PDF in the original order chat");
        const file = await fileStorage.file.privateContent.findById({
          id: document.fileId,
          digest: document.digest,
        });
        expect(Buffer.from(file!.bytes.subarray(0, 4)).toString()).toBe("%PDF");
        expect(
          await worker.messageLinks.find({
            params: {
              filters: {
                and: [{ column: "executionId", method: "eq", value: reply.id }],
              },
            },
          }),
        ).toContainEqual(
          expect.objectContaining({
            variant: "output",
            socialModuleMessageId: document.messageId,
          }),
        );
        expect(await crm.task.get(scope)).toMatchObject({
          stageId: "work",
          assigneeId: workEmployee.id,
        });
        const purchases = () =>
          ecommerce.ordersToBillingModuleTransactions.findAllocations({
            orderId: orderScope.orderId,
            variants: ["purchase"],
          });
        const receipts = await purchases();
        expect(receipts).toHaveLength(1);
        expect(receipts[0]).toMatchObject({
          orderId: orderScope.orderId,
          currencyId: usd.id,
        });
        expect(new Decimal(receipts[0].amount).eq("0.056")).toBe(true);
        const final = await walletBalance(selectedWallet);
        expect(new Decimal(starting).minus(final).toFixed()).toBe("0.056");
        if (alternateWallet) {
          expect(new Decimal(await walletBalance(alternateWallet)).eq(10)).toBe(
            true,
          );
        }
        expect(
          new Decimal(await walletBalance(workEmployee.wallet)).eq("0.028"),
        ).toBe(true);
        expect(
          await subject.workLedger.customerRequest(store.id, request.eventId),
        ).toMatchObject({
          state: "settled",
          workFunding: { orderId: view.orderId, payerWalletId: selectedWallet },
        });
        const calls = provider.mock.calls.length;
        await expect(worker.dispatch(request)).resolves.toEqual(reply);
        expect(provider).toHaveBeenCalledTimes(calls);
        expect(await walletBalance(selectedWallet)).toBe(final);
        expect(await purchases()).toEqual(receipts);
        throw rollback;
      }).catch((error: unknown) => {
        if (error !== rollback) throw error;
      });
    } finally {
      provider.mockRestore();
      if (previousKey === undefined) delete process.env.OPEN_AI_API_KEY;
      else process.env.OPEN_AI_API_KEY = previousKey;
    }
  },
);
