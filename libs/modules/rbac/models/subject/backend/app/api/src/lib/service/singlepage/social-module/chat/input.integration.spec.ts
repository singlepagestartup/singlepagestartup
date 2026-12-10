import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { v5 } from "uuid";
import { DATABASE_OPTIONS, KV_PROVIDER } from "@sps/shared-utils";
import { Provider as KvProvider } from "@sps/providers-kv";
import { createService } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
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
afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

it("stores one authenticated storefront click, resolves the same order on retry and rolls back its three Social relations", async () => {
  expect(["127.0.0.1", "localhost", "::1"]).toContain(DATABASE_OPTIONS.host);
  const subject = createService(createAppAssembly());
  subject.configureCustomerWorkWakeup(() => {});
  const social = subject.modules.social;
  const rollback = new Error("rollback chat button");
  let actionId = "",
    customerId = "",
    orderId = "";
  try {
    await getDrizzle({}).transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        const store = await subject.modules.ecommerce.store.storefront();
        const catalog = await subject.storefront.catalogForStore(store.id);
        // Exercise the configured storefront offer. All buyers and orders are transaction-local.
        const product = catalog.products.find((x) => x.order);
        assert(product);
        const buyer = await subject.create({ data: {} });
        customerId = buyer.id;
        const conversation = await subject.storefront.execute(
          buyer.id,
          { operation: "open-consultation", operationKey: randomUUID() },
          { channel: "web", storeId: store.id },
        );
        const thread = conversation.view;
        assert(thread?.threadId && thread.chatId);
        const key = "execution:" + randomUUID();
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
        const click = () =>
          subject.storefront.execute(
            buyer.id,
            {
              operation: "order-recommendation",
              productId: product.productId,
              messageId: message.id,
            },
            { channel: "web", storeId: store.id },
          );
        const first = (await click()).view;
        assert(first?.orderId);
        orderId = first.orderId;
        const second = (await click()).view;
        assert.equal(second?.orderId, orderId);
        actionId = v5(
          "chat-button:" + buyer.id + ":web",
          v5(product.productId, message.id),
        );
        const action = await social.action.findById({ id: actionId });
        assert.equal(action?.variant, "chat-button");
        assert.equal(action?.payload?.input.messageId, message.id);
        assert.equal(
          (await social.chatsToActions.find(criteria({ actionId })))[0].chatId,
          thread.chatId,
        );
        assert.equal(
          (await social.threadsToActions.find(criteria({ actionId })))[0]
            .threadId,
          thread.threadId,
        );
        const [actor] = await social.profilesToActions.find(
          criteria({ actionId }),
        );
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
        throw rollback;
      }),
    );
  } catch (e) {
    if (e !== rollback) throw e;
  }
  assert(!(await social.action.findById({ id: actionId })));
  assert(!(await subject.findById({ id: customerId })));
  assert(!(await subject.modules.ecommerce.order.findById({ id: orderId })));
}, 60000);
