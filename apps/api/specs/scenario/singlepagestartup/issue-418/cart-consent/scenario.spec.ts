import { connectAgentProvider } from "../../../test-utils/agent-provider";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { signJwt } from "@sps/backend-utils";
import { withConsistencyDatabase } from "@sps/shared-backend-api";
import { createScenarioAssembly } from "../../../test-utils/assembly";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { createService } from "@sps/rbac/models/execution/backend/app/api/src/lib/bootstrap";
import { workAccounts } from "../../../test-utils/work-accounts";
import { Table as PaymentIntent } from "@sps/billing/models/payment-intent/backend/repository/database";
import { Table as TaskStage } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
import { Table as RequestTaskStage } from "@sps/crm/relations/requests-to-tasks-to-stages/backend/repository/database";
import { Table as TaskStageOffer } from "@sps/ecommerce/relations/stores-to-products-to-crm-module-tasks-to-stages/backend/repository/database";
import { Table as ExecutionTaskStage } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/backend/repository/database";
import { Table as SocialMessage } from "@sps/social/models/message/backend/repository/database";
import { Service as ProfileSources } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/social-module/profile/knowledge/sources";
import { Handler as AttachmentHandler } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller/startup/ecommerce-module/customer-work";
import { Handler as MessageHandler } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller/startup/social-module/profile/find-by-id/chat/find-by-id/message/create";
import { Handler as MessageUpdateHandler } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller/startup/social-module/profile/find-by-id/chat/find-by-id/message/update";
import { customerWorkAttachmentPath } from "@sps/rbac/models/subject/sdk/model";
import type { IChatMessage } from "@sps/social/models/message/sdk/model";
import {
  RequestCustomerWorkChat,
  RequestSubjectIdOwner,
} from "@sps/rbac/models/subject/backend/app/middlewares";
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER, RBAC_JWT_SECRET } from "@sps/shared-utils";

import {
  embeddingResponse,
  useFixtureEmbeddings,
} from "../../../test-utils/knowledge-embeddings";

useFixtureEmbeddings();

const rollback = new Error("Remove cart consent fixtures");
const previousOpenAiKey = process.env.OPEN_AI_API_KEY;

beforeAll(() => {
  process.env.OPEN_AI_API_KEY = "cart-fixture-openai-key";
});

afterAll(async () => {
  if (previousOpenAiKey === undefined) delete process.env.OPEN_AI_API_KEY;
  else process.env.OPEN_AI_API_KEY = previousOpenAiKey;
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) {
    kv.client.disconnect();
  }
});

it("checks out the buyer-approved 300 RUB selection without publishing the employee’s knowledge", async () => {
  try {
    await getDrizzle({}).transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        const worker = createService(createScenarioAssembly());
        const { rbac, ecommerce, crm, billing, social } = worker.modules;
        const subject = rbac.subject;
        const owner = await subject.create({ data: {} });
        const buyer = await subject.create({ data: {} });
        const stranger = await subject.create({ data: {} });
        const store = await ecommerce.store.create({ data: {} });
        const otherStore = await ecommerce.store.create({ data: {} });
        for (const target of [store, otherStore]) {
          await rbac.subjectsToEcommerceModuleStores.create({
            data: {
              subjectId: owner.id,
              ecommerceModuleStoreId: target.id,
              variant: "owner",
            },
          });
        }
        const rub = await billing.currency.create({
          data: {
            slug: `cart-rub-${randomUUID()}`,
            title: "RUB",
            symbol: "₽",
            minorUnitDigits: 2,
          },
        });
        const {
          usd: credits,
          storeWallet,
          open,
        } = await workAccounts(subject, store.id, owner.id);
        await billing.walletsToCurrencies.applyDelta(
          storeWallet,
          credits.id,
          "20",
        );

        const createOffer = (storeId: string, title: string) =>
          subject.ecommerceCatalog.createOffer({
            subjectId: owner.id,
            data: {
              storeId,
              product: {
                title: { en: title },
                kind: "digital",
                formula: "unit_price * quantity",
              },
              prices: [{ currencyId: rub.id, amount: "1" }],
            },
          });
        const topUp = await createOffer(store.id, "Account top-up");
        const unrelatedOffer = await createOffer(store.id, "Separate item");
        const foreign = await createOffer(otherStore.id, "Other store top-up");
        const employee =
          await subject.ecommerceModuleStoreFindByIdEmployeeCreate.execute(
            owner.id,
            {
              storeId: store.id,
              name: "Account expert",
              operationKey: randomUUID(),
            },
          );
        if (employee.kind !== "create-employee") {
          throw new Error("Expected a store employee");
        }
        await connectAgentProvider(
          subject,
          owner.id,
          store.id,
          employee.data.id,
          "offline-synthetic-key",
          [
            {
              capability: "text",
              model: "cart-fixture-model",
              terms: {
                maxInputTokens: 32000,
                maxOutputTokens: 300,
                maxCostUsd: "1",
                inputUsdPerMillion: "2",
                outputUsdPerMillion: "4",
                settlementCurrency: "usd",
                workMultiplier: "1.5",
                version: "test-v1",
              },
            },
          ],
        );
        await open(employee.data.id);
        await subject.module.subjectsToEcommerceModuleProducts.create({
          data: {
            subjectId: employee.data.id,
            ecommerceModuleProductId: topUp.offer.productId,
            variant: "store-expert",
          },
        });
        const profileSources = new ProfileSources(subject);
        const { source: specification } = await profileSources.create(
          owner.id,
          {
            profileId: employee.data.profileId,
            slug: `cart-reference-${randomUUID()}`,
            title: "Top-up conditions",
            content: "Top-up conditions version A",
          },
        );
        await expect(
          social.profilesToKnowledgeModuleSources.create({
            data: {
              profileId: employee.data.profileId,
              knowledgeModuleSourceId: specification.id,
              storeId: store.id,
              offerId: topUp.offer.id,
              variant: "product-specification",
            },
          }),
        ).rejects.toThrow(/link the knowledge source to the profile/i);
        await ecommerce.storesToCrmModuleFunnels.save({
          storeId: store.id,
          name: "Top-up purchases",
          kind: "physical-order",

          definition: {
            initialStageId: "payment",
            stages: [
              {
                id: "payment",
                name: "Awaiting confirmation",
                defaultAssigneeSubjectId: employee.data.id,
                behavior: "external-event",
                actions: [
                  {
                    id: "paid",
                    name: "Paid",
                    actors: ["system"],
                    evidence: ["external-event"],
                    outcome: "completed",
                  },
                ],
              },
            ],
          },
        });
        const unrelated = await subject.ecommerceModuleOrderCreate({
          subjectId: buyer.id,
          storeId: store.id,
          productId: unrelatedOffer.product.id,
          offerId: unrelatedOffer.offer.id,
          billingModuleCurrencyId: rub.id,
          quantity: 2,
        });
        await ecommerce.storesToProducts.update({
          id: unrelatedOffer.offer.id,
          data: {
            settings: {
              ...unrelatedOffer.offer.settings,
              closedForNewOrders: true,
            },
          },
        });
        const form = await crm.form.create({
          data: { title: { en: "Account top-up enquiry" } },
        });
        const formStep = await crm.step.create({
          data: { title: { en: "Question" } },
        });
        const formField = await crm.input.create({
          data: {
            title: { en: "Message" },
            variant: "text-default",
            type: "text",
            isRequired: true,
          },
        });
        await crm.formsToSteps.create({
          data: { formId: form.id, stepId: formStep.id },
        });
        await crm.stepsToInputs.create({
          data: { stepId: formStep.id, inputId: formField.id },
        });
        for (const [name, formIds] of [
          ["Top-up consultations", []],
          ["Top-up form consultations", [form.id]],
        ] as const) {
          await ecommerce.storesToCrmModuleFunnels.save({
            storeId: store.id,
            name,
            kind: "consultation",
            bindings: { formIds: [...formIds] },
            definition: {
              initialStageId: "choose",
              stages: [
                {
                  id: "choose",
                  name: "Choose amount",
                  defaultAssigneeSubjectId: employee.data.id,
                  actions: [],
                },
              ],
            },
          });
        }
        const colleague = await subject.create({ data: {} });
        await rbac.subjectsToEcommerceModuleStores.create({
          data: {
            subjectId: colleague.id,
            ecommerceModuleStoreId: store.id,
            variant: "crm-worker",
          },
        });
        const intake = {
          participantIds: [colleague.id, employee.data.id],
          storeId: store.id,
          productId: topUp.product.id,
          offerId: topUp.offer.id,
          operationKey: randomUUID(),
        };
        const invalidKey = randomUUID();
        await expect(
          subject.ecommerceModuleStoreFindByIdOfferFindByIdQuestionCreate.execute(
            owner.id,
            {
              ...intake,
              participantIds: [colleague.id, stranger.id],
              operationKey: invalidKey,
            },
          ),
        ).rejects.toThrow(/employee of this store/);
        expect(
          await crm.task.find({
            params: {
              filters: {
                and: [
                  {
                    column: "openingKey",
                    method: "eq",
                    value: `store-work:${owner.id}:${invalidKey}`,
                  },
                ],
              },
            },
          }),
        ).toHaveLength(0);
        const opened =
          await subject.ecommerceModuleStoreFindByIdOfferFindByIdQuestionCreate.execute(
            owner.id,
            intake,
          );
        if (opened.kind !== "start-work") {
          throw new Error("Expected task intake");
        }
        expect(
          (
            await subject.ecommerceModuleStoreFindByIdOfferFindByIdQuestionCreate.execute(
              owner.id,
              intake,
            )
          ).data.id,
        ).toBe(opened.data.id);
        const colleagueProfile =
          await subject.storeEmployees.ensureActorProfile(colleague.id);
        const memberships = await social.profilesToChats.find({
          params: {
            filters: {
              and: [
                { column: "chatId", method: "eq", value: opened.data.chatId },
              ],
            },
          },
        });
        for (const profileId of [colleagueProfile, employee.data.profileId]) {
          expect(
            memberships.filter((member) => member.profileId === profileId),
          ).toHaveLength(1);
        }
        await expect(
          subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindById.execute(
            colleague.id,
            {
              storeId: store.id,
              taskId: opened.data.id,
            },
          ),
        ).resolves.toMatchObject({ task: { id: opened.data.id } });
        await expect(
          subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindById.execute(
            stranger.id,
            {
              storeId: store.id,
              taskId: opened.data.id,
            },
          ),
        ).rejects.toThrow();
        const ask = (customerId = buyer.id) =>
          subject.customerWork.execute(customerId, {
            operation: "ask",
            storeId: store.id,
            productId: topUp.product.id,
            offerId: topUp.offer.id,
            operationKey: randomUUID(),
          });
        async function submit(
          taskId: string,
          threadId: string,
          customerId = buyer.id,
        ) {
          const text = "Хочу пополнить на 300 рублей";
          const saved = await subject.customerWork.execute(customerId, {
            operation: "message",
            storeId: store.id,
            taskId,
            operationKey: randomUUID(),
            text,
          });
          const message = saved.messages.find((item) => item.body === text);
          if (!message) {
            throw new Error("The buyer message was not recorded");
          }
          const run = await subject.customerWork.pendingForMessage({
            threadId,
            messageId: message.id,
          });
          if (!run) {
            throw new Error("The store-funded request was not queued");
          }
          return run;
        }
        for (const person of [buyer, stranger]) {
          const identity = await subject.module.identity.create({
            data: { email: person.id + "@example.test" },
          });
          await subject.module.subjectsToIdentities.create({
            data: { subjectId: person.id, identityId: identity.id },
          });
        }
        const consultation = await ask();
        const preference = "Показывай мне цены в рублях.";
        await subject.customerWork.execute(buyer.id, {
          operation: "message",
          storeId: store.id,
          taskId: consultation.taskId,
          operationKey: randomUUID(),
          text: "Запомни: " + preference,
        });
        const run = await submit(consultation.taskId, consultation.threadId);
        const referencesFor = async (input: typeof run) => {
          const context = await subject.customerWork.contextForRun(input);
          const chunks = await profileSources.knowledge.searchAuthorizedSources(
            {
              sourceIds: context.knowledgeSourceIds ?? [],
              personalSourceIds: context.personalKnowledgeSourceIds ?? [],
              query: "Top-up conditions and buyer preferences",
            },
          );
          return {
            cartOffers: context.cartOffers,
            references: chunks.map(({ text }) => text).join("\n"),
          };
        };
        const { cartOffers, references } = await referencesFor(run);
        expect(references).toContain("Top-up conditions version A");
        expect(references).toContain(preference);
        const otherChat = await ask(stranger.id);
        const otherRun = await submit(
          otherChat.taskId,
          otherChat.threadId,
          stranger.id,
        );
        const { references: otherReferences } = await referencesFor(otherRun);
        expect(otherReferences).toContain("Top-up conditions version A");
        expect(otherReferences).not.toContain(preference);
        expect(cartOffers).toEqual([
          {
            offerId: topUp.offer.id,
            productId: topUp.product.id,
            title: "Account top-up",
            prices: [
              { currencyId: rub.id, currency: "RUB", unitAmount: "1.00" },
            ],
          },
        ]);
        const selection = {
          offerId: topUp.offer.id,
          currencyId: rub.id,
          quantity: 300,
        };
        await expect(
          subject.customerWork.deliverReply({
            ...run,
            executionId: randomUUID(),
            text: "Other store",
            cartSelection: { ...selection, offerId: foreign.offer.id },
          }),
        ).rejects.toThrow(/unavailable in this store/);

        const fixtureResponse = async (
          request: RequestInfo | URL,
          options?: RequestInit,
        ) => {
          if (String(request).endsWith("/embeddings")) {
            return embeddingResponse(request, options, {
              secret: "offline-synthetic-key",
              model: "text-embedding-3-large",
            });
          }
          expect(String(request)).toBe(
            "https://api.openai.com/v1/chat/completions",
          );
          expect(
            new Headers(options?.headers).get("Authorization") ===
              "Bearer offline-synthetic-key",
          ).toBe(true);
          expect(JSON.parse(String(options?.body))).toMatchObject({
            model: "cart-fixture-model",
            response_format: { type: "json_object" },
          });
          return Response.json({
            id: randomUUID(),
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    reply: "Предлагаю пополнение на 300 рублей.",
                    actionId: null,
                    cartSelection: selection,
                  }),
                },
              },
            ],
            usage: { prompt_tokens: 30, completion_tokens: 10 },
          });
        };
        const external = jest
          .spyOn(globalThis, "fetch")
          .mockImplementation(fixtureResponse);
        try {
          const execution = await worker.dispatch(run);
          await Promise.all(external.mock.results.map(({ value }) => value));
          expect(execution.state).toBe("delivered");
          const reservationId = (await worker.transactionIds(execution.id)).get(
            "reservation",
          );
          expect(reservationId).toBeDefined();
          expect(
            await subject.workLedger.reservationById(store.id, reservationId!),
          ).toMatchObject({
            senderId: null,
            senderWalletId: storeWallet,
          });
          expect(
            external.mock.calls.filter(([url]) =>
              String(url).endsWith("/chat/completions"),
            ),
          ).toHaveLength(1);
        } finally {
          external.mockRestore();
        }
        const waiting = await subject.customerWork.viewForThread(
          buyer.id,
          consultation.threadId,
        );
        const proposal = waiting.cartProposal;
        expect(proposal).toMatchObject({
          ...selection,
          amount: "300.00",
          currency: "RUB",
        });
        expect(proposal?.orderId).toBeUndefined();
        const command = {
          operation: "confirm-cart" as const,
          storeId: store.id,
          taskId: consultation.taskId,
          proposalId: proposal!.id,
          operationKey: randomUUID(),
        };
        await expect(
          subject.customerWork.execute(stranger.id, command),
        ).rejects.toThrow(/conversation could not be found/);
        const accepted = await subject.customerWork.execute(buyer.id, command);
        const orderId = accepted.cartProposal?.orderId;
        expect(orderId).toBeTruthy();
        const approval = await crm.tasksToStages.byOperation(
          consultation.taskId,
          `cart-consent:${proposal!.id}`,
        );
        expect(approval?.detail).toMatchObject({
          orderId,
          cartSelection: {
            ...selection,
            proposalId: proposal!.id,
            amount: "300.00",
          },
        });
        expect(approval?.causeId).toBeNull();
        const [savedApproval] = await tx
          .select({ detail: TaskStage.detail })
          .from(TaskStage)
          .where(eq(TaskStage.id, approval!.id));
        expect(savedApproval.detail).toHaveProperty("cartSelection", {
          quoteVersion: approval!.detail.cartSelection!.quoteVersion,
          amount: "300.00",
        });
        const savedOffers = await tx
          .select({ id: TaskStageOffer.id })
          .from(TaskStageOffer)
          .where(eq(TaskStageOffer.taskToStageId, approval!.id));
        expect(savedOffers).toHaveLength(0);
        expect(
          (
            await subject.customerWork.execute(buyer.id, {
              ...command,
              operationKey: randomUUID(),
            })
          ).cartProposal?.orderId,
        ).toBe(orderId);
        const typed = await subject.customerWork.execute(buyer.id, {
          operation: "message",
          storeId: store.id,
          taskId: consultation.taskId,
          text: "Добавить в корзину",
          operationKey: randomUUID(),
        });
        expect(typed.cartProposal?.orderId).toBe(orderId);
        const proposalLinks = await tx
          .select({
            executionId: ExecutionTaskStage.executionId,
            variant: ExecutionTaskStage.variant,
          })
          .from(ExecutionTaskStage)
          .where(eq(ExecutionTaskStage.crmModuleTaskStageId, approval!.id));
        expect(proposalLinks).toEqual([
          { executionId: proposal!.id, variant: "cart-proposal" },
        ]);
        const requestLinks = await tx
          .select({ id: RequestTaskStage.id })
          .from(RequestTaskStage)
          .where(eq(RequestTaskStage.taskToStageId, approval!.id));
        expect(requestLinks).toHaveLength(0);
        const cart = await ecommerce.order.findByIdCartDetails({
          id: orderId!,
        });
        expect(
          cart.lines.map(({ offerId, quantity }) => ({ offerId, quantity })),
        ).toEqual([{ offerId: topUp.offer.id, quantity: 300 }]);
        await subject.ecommerceOrderCheckout(
          {
            id: buyer.id,
            provider: "dummy",
            billingModule: { currency: { id: rub.id } },
            ecommerceModule: {
              orders: [
                {
                  id: orderId!,
                  lineIds: cart.lines
                    .filter((line) => !line.parentLineId)
                    .map(({ id }) => id),
                },
              ],
            },
          },
          { deferProviderCheckout: true },
        );
        const paymentClaims =
          await ecommerce.order.ordersToBillingModulePaymentIntents.findSelection(
            {
              params: {
                filters: {
                  and: [{ column: "orderId", method: "eq", value: orderId! }],
                },
              },
            },
          );
        expect(paymentClaims).toHaveLength(1);
        expect(
          (await ecommerce.order.findById({ id: unrelated.orderId }))?.type,
        ).toBe("cart");
        expect(
          await ecommerce.order.ordersToBillingModulePaymentIntents.findSelection(
            {
              params: {
                filters: {
                  and: [
                    {
                      column: "orderId",
                      method: "eq",
                      value: unrelated.orderId,
                    },
                  ],
                },
              },
            },
          ),
        ).toHaveLength(0);

        const purchase = await ecommerce.order.work.findByOrder(orderId!);
        expect(purchase?.storeId).toBe(store.id);
        const purchaseScope = {
          orderId: orderId!,
          storeId: store.id,
          taskId: purchase!.taskId,
        };
        const openOrder = { storeId: store.id, orderId: orderId! };
        await expect(
          subject.ecommerceModuleStoreFindByIdOrderFindByIdWorkOpen.execute(
            stranger.id,
            {
              ...openOrder,
              participantIds: [colleague.id],
            },
          ),
        ).rejects.toThrow(/Permission|Not Found/);
        const invited =
          await subject.ecommerceModuleStoreFindByIdOrderFindByIdWorkOpen.execute(
            owner.id,
            {
              ...openOrder,
              participantIds: [colleague.id],
            },
          );
        expect(invited.data.id).toBe(purchase!.taskId);
        const linked =
          await subject.ecommerceModuleStoreFindByIdOrderFindByIdWorkOpen.execute(
            owner.id,
            openOrder,
          );
        expect(linked.data.id).toBe(purchase!.taskId);
        expect(
          (
            await subject.ecommerceModuleStoreFindByIdOrderFindByIdWorkOpen.execute(
              owner.id,
              openOrder,
            )
          ).data.id,
        ).toBe(linked.data.id);
        const purchaseChat = (
          await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindById.execute(
            owner.id,
            {
              storeId: store.id,
              taskId: linked.data.id,
            },
          )
        ).thread!;
        const owned = await subject.taskChatSettings.scope(
          buyer.id,
          purchaseChat.chatId,
        );
        assert.ok(owned);
        await subject.taskChatSettings.addParticipant(owned, buyer.id, {
          profileId: colleagueProfile,
        });
        expect(
          (
            await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindById.execute(
              colleague.id,
              purchaseScope,
            )
          ).thread?.chatId,
        ).toBe(purchaseChat.chatId);
        const orderMembers = await social.profilesToChats.find({
          params: {
            filters: {
              and: [
                { column: "chatId", method: "eq", value: purchaseChat.chatId },
                { column: "profileId", method: "eq", value: colleagueProfile },
              ],
            },
          },
        });
        expect(orderMembers).toHaveLength(1);
        const firstPage =
          await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFind.execute(
            colleague.id,
            {
              storeId: store.id,
              limit: 1,
            },
          );
        expect(firstPage.items).toHaveLength(1);
        assert.ok(firstPage.nextCursor);
        const secondPage =
          await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFind.execute(
            colleague.id,
            {
              storeId: store.id,
              limit: 1,
              cursor: firstPage.nextCursor,
            },
          );
        expect(
          new Set(
            [...firstPage.items, ...secondPage.items].map(({ id }) => id),
          ),
        ).toEqual(new Set([opened.data.id, linked.data.id]));
        const assignedOnly =
          await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFind.execute(
            colleague.id,
            {
              storeId: store.id,
              assigneeId: colleague.id,
            },
          );
        expect(assignedOnly.items).toHaveLength(0);
        await expect(
          subject.ecommerceModuleStoreFindByIdCrmModuleTaskFind.execute(
            stranger.id,
            { storeId: store.id },
          ),
        ).rejects.toThrow();
        const readPurchase = () =>
          subject.orderWork.read(buyer.id, purchaseScope);
        expect((await readPurchase()).expertArchive).toBeUndefined();
        const intentId = paymentClaims[0].billingModulePaymentIntentId;
        await tx
          .update(PaymentIntent)
          .set({ status: "succeeded" })
          .where(eq(PaymentIntent.id, intentId));
        const invoice = await billing.invoice.create({
          data: { amount: 300, status: "paid", provider: "dummy" },
        });
        await billing.paymentIntentsToInvoices.create({
          data: { paymentIntentId: intentId, invoiceId: invoice.id },
        });
        const paying = await ecommerce.order.findById({ id: orderId! });
        const settle = {
          id: orderId!,
          expectedStatus: "paying",
          expectedUpdatedAt: paying!.updatedAt,
          onPaymentSucceeded: async () => {},
        };
        await ecommerce.order.completePaymentStatus(settle);
        expect((await readPurchase()).expertArchive).toBeUndefined();
        await expect(
          subject.orderWork.read(stranger.id, purchaseScope),
        ).rejects.toThrow();
        await profileSources.knowledge.updateSource({
          sourceId: specification.id,
          content: "Top-up conditions version B",
        });
        await ecommerce.order.completePaymentStatus(settle);
        expect((await readPurchase()).expertArchive).toBeUndefined();

        const expiryConsultation = await ask();
        const expiryRun = await submit(
          expiryConsultation.taskId,
          expiryConsultation.threadId,
        );
        const { references: currentContext } = await referencesFor(expiryRun);
        expect(currentContext).toContain("Top-up conditions version B");
        expect(currentContext).not.toContain("Top-up conditions version A");
        const expiryMock = jest
          .spyOn(globalThis, "fetch")
          .mockImplementation(fixtureResponse);
        let expiryExecution: Awaited<ReturnType<typeof worker.dispatch>>;
        try {
          expiryExecution = await worker.dispatch(expiryRun);
        } finally {
          expiryMock.mockRestore();
        }
        expect(expiryExecution.state).toBe("delivered");
        const expiryId = expiryExecution.id;
        const [delivered] = await subject.executionMessages.find({
          params: {
            filters: {
              and: [
                { column: "executionId", method: "eq", value: expiryId },
                { column: "variant", method: "eq", value: "output" },
              ],
            },
          },
        });
        const message = await social.message.findById({
          id: delivered.socialModuleMessageId,
        });
        const expiredProposal = {
          ...message?.metadata?.customerWorkCartProposal,
          expiresAt: new Date(Date.now() - 1000).toISOString(),
        };
        await tx
          .update(SocialMessage)
          .set({
            metadata: {
              ...message?.metadata,
              customerWorkCartProposal: expiredProposal,
            },
          })
          .where(eq(SocialMessage.id, delivered.socialModuleMessageId));
        await expect(
          subject.customerWork.execute(buyer.id, {
            ...command,
            taskId: expiryConsultation.taskId,
            proposalId: expiryId,
            operationKey: randomUUID(),
          }),
        ).rejects.toThrow(/expired/);

        const ownerEmail = owner.id + "@example.test";
        const ownerIdentity = await subject.module.identity.create({
          data: { email: ownerEmail },
        });
        await subject.module.subjectsToIdentities.create({
          data: { subjectId: owner.id, identityId: ownerIdentity.id },
        });
        {
          const submitted = await subject.crmModuleFormRequestCreate({
            subjectId: buyer.id,
            crmModuleFormId: form.id,
            data: {
              submissionId: randomUUID(),
              steps: [
                {
                  id: formStep.id,
                  inputs: [
                    { id: formField.id, string: "I need help with a top-up." },
                  ],
                },
              ],
            },
          });
          const formTask = (
            await crm.task.find({
              params: {
                filters: {
                  and: [
                    {
                      column: "openingKey",
                      method: "eq",
                      value: `crm-form:${submitted.submissionResult.requestId}`,
                    },
                  ],
                },
              },
            })
          )[0];
          expect(formTask).toMatchObject({
            storeId: store.id,
            customerId: buyer.id,
            offerId: null,
            productId: null,
          });
          expect(
            await crm.task.getFunnel({
              storeId: store.id,
              taskId: formTask.id,
            }),
          ).toMatchObject({ bindings: { formIds: [form.id] } });
          expect(
            (
              await subject.customerWork.view(buyer.id, {
                storeId: store.id,
                taskId: formTask.id,
              })
            ).threadId,
          ).toBeTruthy();
          expect(submitted.submissionResult.notificationStatus).toBe("queued");
          expect(
            await worker.modules.notification.notification.find({
              params: {
                filters: {
                  and: [
                    { column: "reciever", method: "eq", value: ownerEmail },
                  ],
                },
              },
            }),
          ).toMatchObject([
            {
              status: "new",
              data: {
                crm: {
                  form: {
                    id: form.id,
                    steps: [
                      {
                        id: formStep.id,
                        inputs: [
                          {
                            id: formField.id,
                            string: "I need help with a top-up.",
                          },
                        ],
                      },
                    ],
                  },
                },
                rbac: { subject: { id: buyer.id } },
              },
            },
          ]);
        }

        const telegramProfile = await social.profile.create({
          data: { variant: "telegram" },
        });
        const telegramChat = await social.chat.create({
          data: { variant: "telegram", sourceSystemId: "99224411" },
        });
        const telegramThread = await social.thread.create({ data: {} });
        await rbac.subjectsToSocialModuleProfiles.create({
          data: {
            variant: "telegram",
            subjectId: buyer.id,
            socialModuleProfileId: telegramProfile.id,
          },
        });
        await social.profilesToChats.create({
          data: { chatId: telegramChat.id, profileId: telegramProfile.id },
        });
        await social.chatsToThreads.create({
          data: { chatId: telegramChat.id, threadId: telegramThread.id },
        });
        await social.threadsToEcommerceModuleProducts.create({
          data: {
            threadId: telegramThread.id,
            ecommerceModuleProductId: topUp.product.id,
          },
        });
        const telegramInput = {
          customerId: buyer.id,
          chatId: telegramChat.id,
          threadId: telegramThread.id,
          profileId: telegramProfile.id,
          text: "Хочу пополнить на 300 рублей",
          sourceSystemId: "355",
          hasAttachments: false,
        };
        const telegramMessage =
          await subject.customerWork.messageFromThread(telegramInput);
        expect(telegramMessage?.description).toBe(telegramInput.text);
        expect(
          (await subject.customerWork.messageFromThread(telegramInput))?.id,
        ).toBe(telegramMessage?.id);
        const telegramWork = await subject.customerWork.viewForThread(
          buyer.id,
          telegramThread.id,
        );
        expect(telegramWork).toMatchObject({
          storeId: store.id,
          offerId: topUp.offer.id,
          chatId: telegramChat.id,
        });
        const browserThread = await ask();
        const [buyerProfile] = await rbac.subjectsToSocialModuleProfiles.find({
          params: {
            filters: {
              and: [
                { column: "subjectId", method: "eq", value: buyer.id },
                { column: "variant", method: "eq", value: "default" },
              ],
            },
          },
        });
        expect(buyerProfile).toBeDefined();
        const router = new Hono();
        const ownerGuard = new RequestSubjectIdOwner().init({
          requireJwt: true,
          activeSubjectId: (token) =>
            subject.isAuthorizedService.getSubjectId(token),
        });
        const authorization = async (subjectId: string) => ({
          Authorization: `Bearer ${await signJwt(
            { subjectId, type: "access", lifetimeInSeconds: 600 },
            RBAC_JWT_SECRET!,
          )}`,
        });
        const buyerHeaders = await authorization(buyer.id);
        const strangerHeaders = await authorization(stranger.id);
        const workChatGuard = new RequestCustomerWorkChat(
          subject.customerWork,
        ).init(true);
        router.post(
          "/api/rbac/subjects/:id/social-module/chats/:socialModuleChatId/profiles",
          ownerGuard,
          workChatGuard,
          (context) => context.body(null, 204),
        );
        router.patch(
          "/api/rbac/subjects/:id/social-module/chats/:socialModuleChatId",
          ownerGuard,
          workChatGuard,
          (context) => context.body(null, 204),
        );
        router.patch(
          "/api/rbac/subjects/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/messages/:socialModuleMessageId",
          ownerGuard,
          workChatGuard,
          (context, next) =>
            new MessageUpdateHandler(subject).execute(context, next),
        );
        router.post(
          "/api/rbac/subjects/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/threads/:socialModuleThreadId/messages",
          ownerGuard,
          (context, next) => new MessageHandler(subject).execute(context, next),
        );
        router.on(
          ["GET", "HEAD"],
          "/api/rbac/subjects/:id/customer-work/threads/:threadId/messages/:messageId/attachments/:attachmentId",
          ownerGuard,
          (context) => new AttachmentHandler(subject).attachment(context),
        );
        const sourceSystemId = randomUUID();
        const script = "const fixture = 42;\n";
        const postMessage = async (source: string) => {
          const form = new FormData();
          form.set("data", JSON.stringify({ sourceSystemId }));
          form.append(
            "files",
            new File([source], "пример.js", { type: "text/javascript" }),
          );
          form.append("files", new File([], "empty.unknown"));
          return router.request(
            `/api/rbac/subjects/${buyer.id}/social-module/profiles/${buyerProfile.socialModuleProfileId}/chats/${browserThread.chatId}/threads/${browserThread.threadId}/messages`,
            { method: "POST", body: form, headers: buyerHeaders },
          );
        };
        const firstSend = await postMessage(script);
        expect(firstSend.status).toBe(200);
        const { data: chatMessage }: { data: IChatMessage } =
          await firstSend.json();
        expect(chatMessage.description).toBe("");
        expect(chatMessage.metadata).not.toHaveProperty(
          "customerWorkAttachments",
        );
        expect(chatMessage.privateAttachments?.map(({ name }) => name)).toEqual(
          ["пример.js", "empty.unknown"],
        );
        const repeated = await postMessage(script);
        const { data: replay }: { data: IChatMessage } = await repeated.json();
        expect(replay).toMatchObject({
          id: chatMessage.id,
          privateAttachments: chatMessage.privateAttachments,
        });
        expect((await postMessage("const fixture = 7;")).status).toBe(409);
        const [scriptFile] = chatMessage.privateAttachments!;
        const downloadPath = customerWorkAttachmentPath(
          buyer.id,
          browserThread.threadId,
          chatMessage.id,
          scriptFile.id,
        );
        const downloaded = await router.request(downloadPath, {
          headers: buyerHeaders,
        });
        expect(downloaded.status).toBe(200);
        expect(downloaded.headers.get("Content-Type")).toBe(
          "application/octet-stream",
        );
        expect(downloaded.headers.get("Content-Disposition")).toContain(
          "attachment;",
        );
        expect(downloaded.headers.get("X-Content-Type-Options")).toBe(
          "nosniff",
        );
        expect(await downloaded.text()).toBe(script);
        const head = await router.request(downloadPath, {
          method: "HEAD",
          headers: buyerHeaders,
        });
        expect(head.status).toBe(200);
        expect(await head.text()).toBe("");
        const other = customerWorkAttachmentPath(
          stranger.id,
          browserThread.threadId,
          chatMessage.id,
          scriptFile.id,
        );
        expect(
          (await router.request(other, { headers: strangerHeaders })).status,
        ).toBe(404);
        expect(
          (await router.request(downloadPath, { headers: strangerHeaders })).ok,
        ).toBe(false);
        expect((await router.request(downloadPath)).ok).toBe(false);
        const misplaced = customerWorkAttachmentPath(
          buyer.id,
          consultation.threadId,
          chatMessage.id,
          scriptFile.id,
        );
        expect(
          (await router.request(misplaced, { headers: buyerHeaders })).status,
        ).toBe(404);
        const fileEvent = await subject.customerWork.pendingForMessage({
          threadId: browserThread.threadId,
          messageId: chatMessage.id,
        });
        expect(fileEvent).toBeDefined();
        const fileContext = await subject.customerWork.contextForRun(
          fileEvent!,
        );
        expect(fileContext.inputAttachments).toContainEqual(
          expect.objectContaining({
            id: scriptFile.id,
            messageId: chatMessage.id,
          }),
        );
        expect(
          fileContext.attachments.map(({ id, name, mimeType }) => ({
            id,
            name,
            mimeType,
          })),
        ).toContainEqual({
          ...scriptFile,
          mimeType: "application/octet-stream",
        });
        const workedChat = `/api/rbac/subjects/${buyer.id}/social-module/chats/${browserThread.chatId}`;
        expect(
          (
            await router.request(workedChat + "/profiles", {
              method: "POST",
              headers: buyerHeaders,
            })
          ).status,
        ).toBe(403);
        expect(
          (
            await router.request(workedChat, {
              method: "PATCH",
              headers: buyerHeaders,
            })
          ).status,
        ).toBe(403);
        const ordinaryChat = await social.chat.create({ data: {} });
        await social.profilesToChats.create({
          data: {
            chatId: ordinaryChat.id,
            profileId: buyerProfile.socialModuleProfileId,
          },
        });
        const misplacedEdit = `/api/rbac/subjects/${buyer.id}/social-module/profiles/${buyerProfile.socialModuleProfileId}/chats/${ordinaryChat.id}/messages/${chatMessage.id}`;
        expect(
          (
            await router.request(misplacedEdit, {
              method: "PATCH",
              headers: buyerHeaders,
            })
          ).status,
        ).toBe(404);
        await expect(
          social.message.update({
            id: chatMessage.id,
            data: { description: "changed" },
          }),
        ).rejects.toThrow(/assigned workflow/);
        await expect(
          social.message.delete({ id: chatMessage.id }),
        ).rejects.toThrow(/assigned workflow/);
        expect(
          await social.message.findById({ id: chatMessage.id }),
        ).toMatchObject({
          description: "",
          variant: "customer-work",
        });
        expect(telegramWork.messages).toHaveLength(1);
        throw rollback;
      }),
    );
  } catch (error) {
    if (error !== rollback) {
      throw error;
    }
  }
});
