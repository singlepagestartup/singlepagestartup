/**
 * BDD Suite: Authenticated storefront recommendation clicks.
 * Given: a buyer receives an order button in a consultation reply.
 * When: the buyer clicks it, retries after the offer is hidden, or sends a typing action.
 * Then: the buyer can reopen the same order, unrelated actions are ignored, and rollback removes the click and its links.
 */
import assert from "node:assert/strict";
import { Service as StorefrontDialog } from "../../../ecommerce/customer-work/storefront-dialog";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { v5 } from "uuid";
import { DATABASE_OPTIONS, KV_PROVIDER } from "@sps/shared-utils";
import { Provider as KvProvider } from "@sps/providers-kv";
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import {
  createAppAssembly,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { criteria } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/customer-work/utils";
import { Table as Task } from "@sps/crm/models/task/backend/repository/database";
import { Table as Action } from "@sps/social/models/action/backend/repository/database";

async function createStorefront(
  subject: ReturnType<typeof configureSubjectRecordAccess>,
  channel: "thread" | "storefront" = "storefront",
) {
  const { billing, ecommerce, social } = subject.modules;
  const store = await ecommerce.store.create({ data: {} });
  const owner = await subject.create({ data: {} });
  const consultant = await subject.create({ data: { variant: "agent" } });
  const profile = await social.profile.create({
    data: {
      variant: "artificial-intelligence",
      adminTitle: "Fixture consultant",
    },
  });
  await subject.module.subjectsToSocialModuleProfiles.create({
    data: {
      subjectId: consultant.id,
      socialModuleProfileId: profile.id,
      variant: "default",
    },
  });
  const storeMembers = subject.module.subjectsToEcommerceModuleStores;
  await storeMembers.create({
    data: {
      subjectId: owner.id,
      ecommerceModuleStoreId: store.id,
      variant: "owner",
    },
  });
  await storeMembers.create({
    data: {
      subjectId: consultant.id,
      ecommerceModuleStoreId: store.id,
      variant: "crm-agent",
    },
  });
  const [existingUsd] = await billing.currency.find(criteria({ slug: "usd" }));
  const usd =
    existingUsd ??
    (await billing.currency.create({
      data: { slug: "usd", title: "USD", symbol: "$", minorUnitDigits: 2 },
    }));
  const consultation = await ecommerce.product.create({
    data: { kind: "service", type: "one_off", adminTitle: "Consultation" },
  });
  await ecommerce.storesToProducts.create({
    data: {
      storeId: store.id,
      productId: consultation.id,
      sku: randomUUID(),
      settings: { standalone: true },
    },
  });
  await subject.ecommerceCatalog.setAttribute({
    subjectId: owner.id,
    data: {
      owner: { type: "store", id: store.id },
      key: "work_request_reserve_usd",
      field: "number",
      number: "1",
    },
  });
  const { offer } = await subject.ecommerceCatalog.createOffer({
    subjectId: owner.id,
    data: {
      storeId: store.id,
      product: {
        kind: "digital",
        title: { en: "Fixture purchase" },
        formula: "unit_price * quantity",
      },
      prices: [{ currencyId: usd.id, amount: "10" }],
    },
  });
  const funnels = ecommerce.storesToCrmModuleFunnels;
  const configureConsultation = () =>
    funnels.save({
      storeId: store.id,
      name: "Consultation",
      kind: "consultation",
      definition: {
        initialStageId: "intake",
        stages: [
          {
            id: "intake",
            name: "Intake",
            output: "chat",
            ...(channel === "storefront" && {
              defaultAssigneeSubjectId: consultant.id,
            }),
            actions: [],
          },
        ],
      },
    });
  if (channel === "storefront") await configureConsultation();
  await funnels.save({
    storeId: store.id,
    name: "Orders",
    kind: "physical-order",
    definition: {
      initialStageId: "order",
      stages: [
        {
          id: "order",
          name: "Order discussion",
          defaultAssigneeSubjectId: owner.id,
          actions: [],
        },
      ],
    },
  });
  return {
    store,
    offer,
    owner,
    usd,
    profile,
    consultant,
    configureConsultation,
  };
}

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

it.each(["execution", "attempt"])(
  "stores one authenticated storefront click, resolves the same order on retry and rolls back its three Social relations (%s reply)",
  async (prefix) => {
    expect(["127.0.0.1", "localhost", "::1"]).toContain(DATABASE_OPTIONS.host);
    const subject = configureSubjectRecordAccess(createAppAssembly());
    subject.configureCustomerWorkWakeup(() => {});
    const social = subject.modules.social;
    const rollback = new Error("rollback chat button");
    let actionId = "",
      customerId = "",
      orderId = "";
    try {
      await getDrizzle({}).transaction((tx) =>
        withConsistencyDatabase(tx, async () => {
          const { store, offer } = await createStorefront(subject);
          const catalog = await subject.storefront.catalogForStore(store.id);
          assert(catalog.consultation);
          const product = catalog.products.find(
            (entry) => entry.offerId === offer.id && entry.order,
          );
          assert(product);
          const buyer = await subject.create({ data: {} });
          customerId = buyer.id;
          const conversation = await subject.storefront.openConsultation(
            buyer.id,
            { operationKey: randomUUID() },
            { channel: "web", storeId: store.id },
          );
          const thread = conversation.view;
          assert(thread?.threadId && thread.chatId);
          const key = `${prefix}:${randomUUID()}`;
          const value = "svc:order:" + product.productId;
          const message = await social.message.createWorkMessage({
            description: "Rollback recommendation",
            metadata: {
              storefrontOrderButtons: true,
              storefrontOrderOffer: {
                storeId: store.id,
                productId: product.productId,
                offerId: product.offerId,
              },
            },
            interaction: {
              inline_keyboard: [[{ text: "Order test", callback_data: value }]],
            },
          });
          await social.message.bindWorkReply(message.id, key);
          await social.chatsToMessages.create({
            data: { chatId: thread.chatId, messageId: message.id },
          });
          await social.threadsToMessages.append({
            data: { threadId: thread.threadId, messageId: message.id },
          });
          const options = { channel: "web" as const, storeId: store.id };
          const selected = () => subject.storefront.selected(buyer.id, options);
          const exit = () => subject.storefront.exit(buyer.id, options);
          const assertSingleOrder = async () => {
            const orders =
              await subject.module.subjectsToEcommerceModuleOrders.find(
                criteria({ subjectId: buyer.id }),
              );
            assert.deepEqual(
              orders.map((link) => link.ecommerceModuleOrderId),
              [orderId],
            );
            expect(
              await subject.modules.ecommerce.ordersToProducts.findSelection(
                criteria({ orderId }),
              ),
            ).toMatchObject([
              { productId: product.productId, offerId: offer.id, quantity: 1 },
            ]);
          };
          const click = () =>
            subject.storefront.orderRecommendation(
              buyer.id,
              {
                productId: product.productId,
                messageId: message.id,
              },
              options,
            );
          const first = (await click()).view;
          assert(first?.orderId);
          orderId = first.orderId;
          assert.equal(first.offerId, offer.id);
          assert.equal(first.consultationTaskId, thread.taskId);
          assert(
            await subject.modules.ecommerce.order.findById({ id: orderId }),
          );
          await subject.modules.ecommerce.storesToProducts.update({
            id: offer.id,
            data: { variant: "hidden" },
          });
          assert(
            !(await subject.storefront.catalogForStore(store.id)).products.some(
              (entry) => entry.productId === product.productId,
            ),
          );
          await exit();
          const second = (await click()).view;
          assert.equal(second?.orderId, orderId);
          assert.equal(second?.taskId, first.taskId);
          assert.equal((await selected())?.taskId, first.taskId);
          await assertSingleOrder();
          const actions = await social.threadsToActions.find(
            criteria({ threadId: thread.threadId }),
          );
          assert.equal(actions.length, 1);
          actionId = actions[0].actionId;
          const action = await social.action.findById({ id: actionId });
          assert.equal(action?.variant, "chat-button");
          assert.equal(action?.payload?.input.messageId, message.id);
          expect(
            await social.chatsToActions.find(criteria({ actionId })),
          ).toMatchObject([{ chatId: thread.chatId }]);
          const actors = await social.profilesToActions.find(
            criteria({ actionId }),
          );
          assert.equal(actors.length, 1);
          const [actor] = actors;
          assert(
            (
              await subject.module.subjectsToSocialModuleProfiles.find(
                criteria({ subjectId: buyer.id }),
              )
            ).some((r) => r.socialModuleProfileId === actor.profileId),
          );
          await assert.rejects(
            subject.chatInput.record(
              buyer.id,
              {
                kind: "storefront-dialog",
                channel: "web",
                operationKey: v5(product.productId, message.id),
                value,
                messageId: message.id,
                language: "en",
              },
              { threadId: thread.threadId },
            ),
            /another action/,
          );
          const stranger = await subject.create({ data: {} });
          await assert.rejects(
            subject.handleChatInput(stranger.id, {
              kind: "action",
              id: actionId,
            }),
            /unavailable/,
          );
          await assert.rejects(
            social.action.update({
              id: actionId,
              data: { payload: { label: "tampered" } },
            }),
          );
          await assert.rejects(
            social.action.create({
              data: {
                variant: "chat-button",
                payload: { input: action!.payload?.input },
              },
            }),
          );
          await exit();
          // Simulate an unrelated action with the same payload and placement.
          await tx
            .update(Action)
            .set({ variant: "typing" })
            .where(eq(Action.id, actionId));
          assert.deepEqual(
            await subject.handleChatInput(buyer.id, {
              kind: "action",
              id: actionId,
            }),
            {},
          );
          assert.equal(await selected(), undefined);
          await assertSingleOrder();
          throw rollback;
        }),
      );
    } catch (e) {
      if (e !== rollback) throw e;
    }
    assert(!(await social.action.findById({ id: actionId })));
    assert.equal(
      (await social.chatsToActions.find(criteria({ actionId }))).length,
      0,
    );
    assert.equal(
      (await social.threadsToActions.find(criteria({ actionId }))).length,
      0,
    );
    assert.equal(
      (await social.profilesToActions.find(criteria({ actionId }))).length,
      0,
    );
    assert(!(await subject.findById({ id: customerId })));
    assert(!(await subject.modules.ecommerce.order.findById({ id: orderId })));
  },
  60000,
);

it("keeps the quoted Telegram product on the saved question after viewing a different card", async () => {
  const subject = configureSubjectRecordAccess(createAppAssembly());
  subject.configureCustomerWorkWakeup(() => {});
  const social = subject.modules.social;
  const rollback = new Error("Discard quoted cards");
  const clock = jest.spyOn(Date, "now");
  try {
    await getDrizzle({}).transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        const { store, offer, owner, usd } = await createStorefront(subject);
        const { offer: other } = await subject.ecommerceCatalog.createOffer({
          subjectId: owner.id,
          data: {
            storeId: store.id,
            product: {
              kind: "digital",
              title: { en: "Other purchase" },
              formula: "unit_price * quantity",
            },
            prices: [{ currencyId: usd.id, amount: "20" }],
          },
        });
        const buyer = await subject.create({ data: {} });
        const replies: { id: string }[] = [];
        const options = {
          storeId: store.id,
          scope: "telegram",
          onReply: async (_conversation: unknown, message: { id: string }) => {
            replies.push(message);
          },
        };
        const turn = await subject.storefront.dialog(
          buyer.id,
          {
            kind: "text",
            operationKey: randomUUID(),
            language: "ru",
            text: "/catalog",
          },
          options,
        );
        assert(turn.conversation);
        const catalog = replies.at(-1)!;
        const conversation = turn.conversation;
        const cards: string[] = [];
        const dialog = new StorefrontDialog(subject);
        const unexpected = async (): Promise<never> => {
          throw new Error(
            "Browsing cards should keep the existing conversation",
          );
        };
        for (const row of [offer, other]) {
          const value = "sf:product:" + row.productId;
          await dialog.turn(
            buyer.id,
            {
              kind: "button",
              operationKey: randomUUID(),
              messageId: catalog.id,
              language: "ru",
              value,
              threadId: conversation.threadId,
            },
            {
              ...options,
              telegram: true,
              files: [],
              current: async () => conversation,
              select: async () => {},
              orders: async () => [],
              openConsultation: async () => conversation,
              resume: async (id) => {
                expect(id).toBe(conversation.taskId);
                return conversation;
              },
              order: unexpected,
              afterCommit: () => {},
            },
          );
          const id = replies.at(-1)!.id;
          const card = await social.message.findById({ id });
          expect(card?.metadata?.productCardReference).toEqual({
            storeId: store.id,
            productId: row.productId,
            offerId: row.id,
          });
          cards.push(id);
        }
        const text = "Какие услуги есть?";
        const operationKey = randomUUID(),
          sourceSystemId = randomUUID();
        clock.mockReturnValue(Date.now() + 6000);
        const quote = (messageId: string) =>
          subject.storefront.dialog(
            buyer.id,
            { kind: "text", operationKey, language: "ru", text },
            { ...options, sourceSystemId, replyToMessageId: messageId },
          );
        await quote(cards[0]);
        await quote(cards[0]);
        await expect(quote(cards[1])).rejects.toThrow("Conflict error");
        const saved = await social.message.find(criteria({ sourceSystemId }));
        expect(saved).toHaveLength(1);
        expect(saved[0]).toMatchObject({
          description: text,
          metadata: {
            attachedProduct: {
              storeId: store.id,
              productId: offer.productId,
              offerId: offer.id,
            },
          },
        });
        throw rollback;
      }),
    );
  } catch (error) {
    if (error !== rollback) throw error;
  } finally {
    clock.mockRestore();
  }
});

it("opens a task from an ordinary chat using the current consultation and its authorized employee", async () => {
  const subject = configureSubjectRecordAccess(createAppAssembly());
  subject.configureCustomerWorkWakeup(() => {});
  const { social, crm } = subject.modules;
  const rollback = new Error("Discard ordinary conversation");
  try {
    await getDrizzle({}).transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        const { store, profile, consultant, configureConsultation } =
          await createStorefront(subject, "thread");
        const buyer = await subject.create({ data: {} });
        const author = await social.profile.create({ data: {} });
        await subject.module.subjectsToSocialModuleProfiles.create({
          data: { subjectId: buyer.id, socialModuleProfileId: author.id },
        });
        const chat = await social.chat.create({ data: {} });
        const thread = await social.thread.create({ data: {} });
        await social.chatsToThreads.create({
          data: { chatId: chat.id, threadId: thread.id },
        });
        await social.profilesToChats.create({
          data: { chatId: chat.id, profileId: author.id },
        });
        const input = {
          customerId: buyer.id,
          chatId: chat.id,
          threadId: thread.id,
          profileId: author.id,
          text: "I need a consultation",
          hasAttachments: false,
          sourceSystemId: randomUUID(),
        };
        const send = () => subject.customerWork.messageFromThread(input);
        const current = () =>
          social.threadsToCrmModuleTasks.forThread(thread.id, chat.id);
        await social.profilesToChats.create({
          data: { chatId: chat.id, profileId: profile.id },
        });
        expect(await send()).toBeNull();
        expect(await current()).toBeFalsy();
        await expect(
          subject.module.subjectsToEcommerceModuleOrders.find(
            criteria({ subjectId: buyer.id }),
          ),
        ).resolves.toEqual([]);
        const consultationFunnel = await configureConsultation();
        const saved = await send();
        assert(saved);
        const link = await current();
        assert(link);
        const scope = { storeId: store.id, taskId: link.crmModuleTaskId };
        await expect(crm.task.get(scope)).resolves.toMatchObject({
          customerId: buyer.id,
          assigneeId: consultant.id,
          assigneeKind: "ai",
        });
        await expect(crm.task.getFunnel(scope)).resolves.toMatchObject({
          id: consultationFunnel.id,
          revision: consultationFunnel.revision,
        });
        await expect(
          social.message.findById({ id: saved.id }),
        ).resolves.toMatchObject({ description: input.text });
        await expect(send()).resolves.toMatchObject({ id: saved.id });
        await expect(
          social.threadsToCrmModuleTasks.channels({ chatId: chat.id }),
        ).resolves.toMatchObject([{ crmModuleTaskId: scope.taskId }]);
        await expect(
          social.message.find(
            criteria({ sourceSystemId: input.sourceSystemId }),
          ),
        ).resolves.toHaveLength(1);
        await tx
          .update(Task)
          .set({ deletedAt: new Date() })
          .where(eq(Task.id, scope.taskId));
        await expect(
          social.threadsToCrmModuleTasks.channels({ chatId: chat.id }),
        ).resolves.toEqual([]);
        // An archived consultation still owns its thread. Treating it as ordinary
        // would expose the public chat path for work attachments.
        await expect(current()).resolves.toMatchObject({
          crmModuleTaskId: scope.taskId,
        });
        throw rollback;
      }),
    );
  } catch (error) {
    if (error !== rollback) throw error;
  }
});
