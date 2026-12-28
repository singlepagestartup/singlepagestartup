import { Service as CustomerWork } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/ecommerce/customer-work";
import { connectAgentProvider } from "../../../test-utils/agent-provider";
import { randomUUID } from "node:crypto";
import Decimal from "decimal.js";
import { withConsistencyTransaction } from "@sps/shared-backend-api";
import { createScenarioAssembly } from "../../../test-utils/assembly";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { customerWorkReplyFailureNoticeKey } from "@sps/rbac/models/subject/sdk/model";
import { Provider as KvProvider } from "@sps/providers-kv";
import { createService } from "@sps/rbac/models/execution/backend/app/api/src/lib/bootstrap";
import { KV_PROVIDER, OPEN_AI_STAGE_DECISION_MODEL } from "@sps/shared-utils";
import {
  expectWorkPayment,
  workAccounts,
} from "../../../test-utils/work-accounts";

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
    const credential = "offline-metered-brief";
    const briefRequest =
      "My company builds websites. Please start my business brief.";
    const fundingConfirmation =
      "I have funded the wallet. Please continue preparing my brief.";
    const asksForBrief = (context: string) =>
      context.includes(briefRequest) || context.includes(fundingConfirmation);
    let verifyProviderHold: (() => Promise<void>) | undefined;
    const provider = jest
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (url, options) => {
        expect(
          new Headers(options?.headers).get("authorization") ===
            `Bearer ${credential}`,
        ).toBe(true);
        const request = JSON.parse(String(options?.body));
        if (String(url) === "https://api.openai.com/v1/decisions") {
          expect(request.model).toBe(OPEN_AI_STAGE_DECISION_MODEL);
          expect(request.questions).toHaveLength(1);
          const [question] = request.questions as {
            name: string;
            choices: { value: string }[];
          }[];
          expect(question.name).toBe("stage_progress");
          const offered = question.choices.map(({ value }) => value);
          const context = JSON.stringify(request.input);
          let choice = offered.includes("stay") ? "stay" : "stay_reply";
          if (asksForBrief(context) && !context.includes(pdfReply)) {
            if (offered.includes("advance_result")) {
              choice = "advance_result";
            } else if (offered.includes("stay_result")) {
              choice = "stay_result";
            }
          }
          expect(offered).toContain(choice);
          return Response.json(
            {
              model: request.model,
              answers: [
                {
                  type: "choice",
                  name: question.name,
                  choice,
                  confidence: 1,
                  probabilities: offered.map((value) => ({
                    value,
                    probability: value === choice ? 1 : 0,
                  })),
                },
              ],
              usage: {
                input_tokens: 1000,
                input_tokens_details: {
                  cached_tokens: 0,
                  cache_write_tokens: 0,
                },
                output_tokens: 0,
              },
            },
            { headers: { "x-request-id": randomUUID() } },
          );
        }
        expect(String(url)).toBe("https://api.openai.com/v1/chat/completions");
        const context = JSON.stringify(request.messages);
        const isPdf = context.includes("requested PDF content");
        let content = "Tell me about your business and the brief you need.";
        if (
          context.includes("Decide whether the current CRM stage condition")
        ) {
          content = JSON.stringify({
            complete: asksForBrief(context) && !context.includes(pdfReply),
          });
        } else if (isPdf) {
          expect(request.model).toBe("gpt-6.2-astra");
          if (asksForBrief(context)) {
            await verifyProviderHold?.();
            content = JSON.stringify({
              reply: pdfReply,
              artifactText:
                "Business brief\nGoal: open a new store.\nOpen question: what is the budget?",
            });
          } else {
            content = JSON.stringify({ reply: content, artifactText: null });
          }
        }
        return Response.json({
          id: randomUUID(),
          choices: [{ message: { content } }],
          usage: { prompt_tokens: 1000, completion_tokens: 500 },
        });
      });
    try {
      await withConsistencyTransaction(getDrizzle({}), async () => {
        const worker = createService(createScenarioAssembly());
        const { billing, crm, ecommerce, fileStorage, rbac } = worker.modules;
        const subject = rbac.subject;
        const delivery = subject.messageDelivery;
        worker.modules.social.message.configureDelivery({
          created: (id) => delivery.publish(id),
          linked: (id) => delivery.linked(id),
        });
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
          const result =
            await subject.ecommerceModuleStoreFindByIdEmployeeCreate.execute(
              owner.id,
              {
                storeId: store.id,
                name,
                operationKey: randomUUID(),
              },
            );
          if (result.kind !== "create-employee")
            throw new Error("Expected a store employee");
          await connectAgentProvider(
            subject,
            owner.id,
            store.id,
            result.data.id,
            credential,
          );
          return { ...result.data, wallet: await open(result.data.id) };
        };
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
            settings: { standalone: true, workPaymentMode: "metered" },
            prices: [{ currencyId: usd.id, amount: "0" }],
          },
        });
        await catalog.setAttribute({
          subjectId: owner.id,
          data: {
            owner: { type: "store", id: store.id },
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
        const startsInTerms = balance === "funded" || balance === "primary";
        const saved = await ecommerce.storesToCrmModuleFunnels.save({
          storeId: store.id,
          name: "Metered business brief",
          kind: "individual-service",
          bindings: {},
          definition: {
            initialStageId: startsInTerms ? "terms" : "work",
            stages: [
              ...(!startsInTerms
                ? []
                : [
                    {
                      id: "terms",
                      name: "Terms",
                      output: "chat" as const,
                      defaultAssigneeSubjectId: workEmployee.id,
                      provider: { modelId: "gpt-6.2-sol" },
                      instruction:
                        "Answer questions about the offer and ask what brief the customer needs.",
                      evidenceInstruction:
                        "The customer described their business or asked to start the brief.",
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
                actions: [],
              },
            ],
          },
        });
        await ecommerce.storesToProductsToCrmModuleFunnels.assign({
          storeId: store.id,
          productId: product.id,
          funnelId: saved.id,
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
        const orderIds = async () =>
          (
            await ecommerce.storesToOrders.find({
              params: {
                filters: {
                  and: [{ column: "storeId", method: "eq", value: store.id }],
                },
              },
            })
          )
            .map(({ orderId }) => orderId)
            .sort();
        const briefReplies = async () =>
          (
            await work.viewForOrder(buyer.id, store.id, orderScope.orderId)
          )?.messages.filter(
            ({ kind, body }) => kind === "operator" && body === pdfReply,
          );
        const originalOrders = await orderIds();
        const purchases = () =>
          ecommerce.ordersToBillingModuleTransactions.findAllocations({
            orderId: orderScope.orderId,
            variants: ["purchase"],
          });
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
        if (startsInTerms) {
          expect(await crm.task.get(scope)).toMatchObject({
            stageId: "terms",
            status: "active",
            deadlineAt: null,
            nextActionAt: null,
          });
        } else {
          expect((await crm.task.get(scope)).stageId).toBe("work");
        }

        const [opening] = await work.listPendingWork({ taskId: scope.taskId });
        expect(opening).toBeDefined();
        const opened = await worker.dispatch(opening);
        expect(opened.state).toBe(
          balance === "missing" || balance === "insufficient"
            ? "failed"
            : "delivered",
        );
        expect((await orderWork.findByOrder(view.orderId))?.files).toEqual([]);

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
        const earlierCharges = await purchases();
        if (startsInTerms) {
          expect(earlierCharges).not.toHaveLength(0);
          await catalog.setAttribute({
            subjectId: owner.id,
            data: {
              owner: { type: "offer", id: offer.id },
              key: "price_formula",
              field: "formula",
              formula: "provider_usd * 3",
            },
          });
        }
        const process = async (input: { eventId: string }) => {
          const result = await subject.handleChatInput(workEmployee.id, {
            kind: "message",
            id: input.eventId,
          });
          if (!result)
            throw new Error(
              "Expected an execution for the current buyer message",
            );
          return result;
        };
        const request = await sendBrief(briefRequest);
        const repeat = () =>
          subject.handleChatInput(workEmployee.id, {
            kind: "message",
            id: request.eventId,
          });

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
          expect((await process(request)).state).toBe("failed");
          const failureNotices = () =>
            worker.modules.social.message.find({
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
          const [notice] = await failureNotices();
          expect(notice).toBeDefined();
          expect(
            await crm.tasksToStages.findByIdEvent({ id: request.eventId }),
          ).toBeFalsy();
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
          const employeeReads = () =>
            worker.modules.social.profilesToMessages.find({
              params: {
                filters: {
                  and: [
                    {
                      column: "messageId",
                      method: "eq",
                      value: request.eventId,
                    },
                    {
                      column: "profileId",
                      method: "eq",
                      value: workEmployee.profileId,
                    },
                    { column: "variant", method: "eq", value: "read" },
                  ],
                },
              },
            });
          const executionIds = async () =>
            (await worker.findForTask(scope))
              .filter((row) => row.eventId === request.eventId)
              .map((row) => row.id)
              .sort();
          const failedExecutions = await executionIds();
          expect(await employeeReads()).toEqual([]);
          const calls = provider.mock.calls.length;
          expect(await repeat()).toBeFalsy();
          expect(await executionIds()).toEqual(failedExecutions);
          expect(await employeeReads()).toEqual([]);
          expect((await failureNotices()).map((row) => row.id)).toEqual([
            notice.id,
          ]);
          expect(await briefReplies()).toEqual([]);
          expect(await orderIds()).toEqual(originalOrders);
          expect(
            await subject.workLedger.customerRequest(store.id, request.eventId),
          ).toBeFalsy();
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
          const resumed = await sendBrief(fundingConfirmation);
          verifyProviderHold = async () => {
            const hold = await subject.workLedger.customerRequest(
              store.id,
              resumed.eventId,
            );
            expect(hold?.state).toBe("held");
          };
          const delivered = await process(resumed);
          expect(delivered.state).toBe("delivered");
          expect(
            (await orderWork.findByOrder(view.orderId))?.files.at(-1)
              ?.originalMimeType,
          ).toBe("application/pdf");
          expect(await briefReplies()).toHaveLength(1);
          expect(await orderIds()).toEqual(originalOrders);
          const executions = (await worker.findForTask(scope)).filter(
            ({ eventId }) => eventId === resumed.eventId,
          );
          expect(executions.map(({ stepKey }) => stepKey).sort()).toEqual([
            "reply",
            "stage-check",
          ]);
          const transactions = await Promise.all(
            executions.map(({ id }) => worker.transactionIds(id)),
          );
          expect(
            (await purchases())
              .map(({ transactionId }) => transactionId)
              .sort(),
          ).toEqual(
            transactions.map((ids) => ids.get("customer-payment")).sort(),
          );
          throw rollback;
        }
        const acknowledge = CustomerWork.prototype.ack;
        let interrupted = false;
        const deferred =
          balance === "funded"
            ? jest
                .spyOn(CustomerWork.prototype, "ack")
                .mockImplementation(async function (this: CustomerWork, input) {
                  if (
                    !interrupted &&
                    input.messageId === request.eventId &&
                    !input.failed
                  ) {
                    interrupted = true;
                    return false;
                  }
                  return acknowledge.call(this, input);
                })
            : undefined;
        let reply;
        try {
          reply = await process(request);
        } finally {
          deferred?.mockRestore();
        }
        if (interrupted) {
          expect(reply.state).toBe("queued");
          const runs = await worker.findForTask(scope);
          const completedReply = runs.find(
            (row) =>
              row.eventId === request.eventId &&
              row.state === "delivered" &&
              row.stepKey !== "stage-check",
          );
          if (!completedReply)
            throw new Error(
              "Missing delivered execution after a skipped acknowledgement",
            );
          const published = await briefReplies();
          expect(published).toHaveLength(1);
          const read = await worker.modules.social.profilesToMessages.find({
            params: {
              filters: {
                and: [
                  { column: "messageId", method: "eq", value: request.eventId },
                  {
                    column: "profileId",
                    method: "eq",
                    value: workEmployee.profileId,
                  },
                  { column: "variant", method: "eq", value: "read" },
                ],
              },
            },
          });
          expect(read).toHaveLength(1);
          expect(
            await subject.workLedger.customerRequest(store.id, request.eventId),
          ).toMatchObject({ state: "held" });
          const calls = provider.mock.calls.length;
          const allocated = await purchases();
          await repeat();
          expect(
            await subject.workLedger.customerRequest(store.id, request.eventId),
          ).toMatchObject({ state: "settled" });
          expect(
            (await worker.findForTask(scope)).map((row) => row.id).sort(),
          ).toEqual(runs.map((row) => row.id).sort());
          expect(await purchases()).toEqual(allocated);
          expect(provider.mock.calls).toHaveLength(calls);
          expect(await briefReplies()).toEqual(published);
          reply = { id: completedReply.id, state: completedReply.state };
        }
        if (balance === "funded") expect(interrupted).toBe(true);
        expect(reply.state).toBe("delivered");
        const execution = await worker.findExecution(reply.id);
        expect(execution).toMatchObject({
          providerMode: "identity",
          providerIdentityId: expect.any(String),
          credentialVersion: expect.any(String),
          stageId: "work",
          executorId: workEmployee.id,
          requesterId: buyer.id,
          result: { text: pdfReply, usage: { usd: "0.028" } },
        });
        const completed = await orderWork.findByOrder(view.orderId);
        const version = completed?.files.at(-1);
        if (!version) throw new Error("Expected an order file");
        expect(version.originalMimeType).toBe("application/pdf");
        const [message] = await worker.modules.social.message.find({
          params: {
            filters: {
              and: [
                {
                  column: "workReplyKey",
                  method: "eq",
                  value: `execution:${reply.id}`,
                },
              ],
            },
          },
        });
        expect(message.metadata?.orderResultFileId).toBe(
          version.originalFileId,
        );
        const deliveredReplies = await briefReplies();
        expect(deliveredReplies).toEqual([
          expect.objectContaining({ id: message.id }),
        ]);
        const file = await fileStorage.file.privateContent.findById({
          id: version.originalFileId,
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
            socialModuleMessageId: message.id,
          }),
        );
        expect(await crm.task.get(scope)).toMatchObject({
          stageId: "work",
          assigneeId: workEmployee.id,
        });
        const receipts = await purchases();
        expect(receipts).toEqual(expect.arrayContaining(earlierCharges));
        expect(receipts.length).toBeGreaterThanOrEqual(startsInTerms ? 2 : 1);
        for (const receipt of receipts) {
          expect(receipt).toMatchObject({
            orderId: orderScope.orderId,
            currencyId: usd.id,
          });
        }
        const charge = receipts.reduce(
          (sum, receipt) => sum.plus(receipt.amount),
          new Decimal(0),
        );
        const transactionIds = await worker.transactionIds(reply.id);
        const actionCharge = receipts.find(
          (receipt) =>
            receipt.transactionId === transactionIds.get("customer-payment"),
        );
        expect(
          new Decimal(actionCharge!.amount).eq(
            startsInTerms ? "0.084" : "0.056",
          ),
        ).toBe(true);
        const billed = await expectWorkPayment(
          billing,
          actionCharge!.transactionId,
          actionCharge!.amount,
          usd.id,
        );
        const final = await walletBalance(selectedWallet);
        expect(new Decimal(starting).minus(final).eq(charge)).toBe(true);
        if (alternateWallet) {
          expect(new Decimal(await walletBalance(alternateWallet)).eq(10)).toBe(
            true,
          );
        }
        const payout = await billing.transaction.findByIdReceipt({
          id: transactionIds.get("payout")!,
        });
        expect(new Decimal(payout!.amount).eq("0.028")).toBe(true);
        const payouts =
          await ecommerce.ordersToBillingModuleTransactions.findAllocations({
            orderId: orderScope.orderId,
            variants: ["work-expense"],
          });
        const totalPayout = payouts.reduce(
          (sum, receipt) => sum.plus(receipt.amount),
          new Decimal(0),
        );
        expect(
          new Decimal(await walletBalance(workEmployee.wallet)).eq(totalPayout),
        ).toBe(true);
        expect(
          await subject.workLedger.customerRequest(store.id, request.eventId),
        ).toMatchObject({
          state: "settled",
          workFunding: { orderId: view.orderId, payerWalletId: selectedWallet },
        });
        const calls = provider.mock.calls.length;
        await expect(repeat()).resolves.toBeFalsy();
        expect(provider).toHaveBeenCalledTimes(calls);
        expect(await walletBalance(selectedWallet)).toBe(final);
        expect(await purchases()).toEqual(receipts);
        expect(await orderIds()).toEqual(originalOrders);
        expect(await briefReplies()).toEqual(deliveredReplies);
        expect((await orderWork.findByOrder(view.orderId))?.files).toEqual(
          completed?.files,
        );
        expect(
          (await worker.transactionIds(reply.id)).get("customer-payment"),
        ).toBe(actionCharge!.transactionId);
        await expect(
          expectWorkPayment(
            billing,
            actionCharge!.transactionId,
            actionCharge!.amount,
            usd.id,
          ),
        ).resolves.toEqual(billed);
        throw rollback;
      }).catch((error: unknown) => {
        if (error !== rollback) throw error;
      });
    } finally {
      provider.mockRestore();
    }
  },
);
