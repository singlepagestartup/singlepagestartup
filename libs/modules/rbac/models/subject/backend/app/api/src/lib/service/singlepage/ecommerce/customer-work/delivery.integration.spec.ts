/**
 * BDD Suite: outbound notices for the buyer's Telegram conversation
 * Given saved wallet and rate notices
 * When a linked customer or a different customer receives a reply
 * Then only the linked account has a queued text message without web-only controls.
 */
import { randomUUID } from "node:crypto";
import {
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { KV_PROVIDER } from "@sps/shared-utils";
import { Provider as KvProvider } from "@sps/providers-kv";
import { criteria } from "./utils";
import {
  customerWorkRateCallback,
  customerWorkRatePromptKey,
} from "@sps/rbac/models/subject/sdk/model";
import type { IModel as Message } from "@sps/social/models/message/sdk/model";
import { withSocialMessageSystemMetadata } from "@sps/social/models/message/sdk/model";
import { SUPPORT_THREAD_VARIANT } from "@sps/social/models/thread/sdk/model";
import { Service } from "./delivery";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

it("queues wallet and rate notices as text for the customer's linked Telegram thread", async () => {
  const subject = configureSubjectRecordAccess(createAppAssembly());
  const notifications = subject.modules.notification;
  const send = jest
    .spyOn(notifications.notification, "send")
    .mockResolvedValue(null);
  const rollback = new Error("Discard notices without sending");
  try {
    await withConsistencyTransaction(getDrizzle({}), async () => {
      const telegramThread = {
        id: "thread",
        variant: "default",
        title: "Бриф бизнеса",
        metadata: { telegramStorefrontChatId: "27" },
      };
      const thread = jest.fn().mockResolvedValue(telegramThread);

      const owner = jest.fn().mockResolvedValue([{ subjectId: "customer" }]);
      const delivery = new Service({
        module: {
          identity: { find: async () => [{ id: "identity" }] },
          subjectsToIdentities: { find: owner },
        },
        modules: {
          crm: {
            task: {
              findById: async () => ({
                id: "task",
                orderId: "order",
                customerId: "customer",
              }),
            },
          },
          social: {
            chat: { findById: async () => ({ variant: "customer-work" }) },
            thread: { findById: thread },
            chatsToCrmModuleTasks: {
              forThread: async () => ({ crmModuleTaskId: "task" }),
            },
          },
          notification: notifications,
        },
      } as unknown as ConstructorParameters<typeof Service>[0]);
      const message = {
        id: randomUUID(),
        variant: "customer-work",
        description:
          "Недостаточно USD для ответа. Пополните счёт и отправьте запрос ещё раз.",
        metadata: withSocialMessageSystemMetadata({
          source: "rbac.work-reply-failure",
        }),
      } as Message;
      const input = {
        customerId: "customer",
        chatId: "chat",
        threadId: telegramThread.id,
        message,
      };
      const lookup = (id: string) =>
        notifications.notification.findById({ id });
      const expectText = async (notice: Message) => {
        const data = { ...input, message: notice };
        await delivery.queue(data);
        await delivery.queue(data);
        const queued = await lookup(notice.id);
        expect(queued).toMatchObject({
          reciever: "27",
          attachments: [],
          data: {
            socialModule: {
              message: {
                description:
                  "Заказ / Order order · Бриф бизнеса\n\n" + notice.description,
              },
            },
          },
        });
        expect(
          queued?.data?.socialModule?.message?.interaction,
        ).toBeUndefined();
        const links = criteria({ notificationId: notice.id });
        await expect(
          notifications.topicsToNotifications.find(links),
        ).resolves.toHaveLength(1);
        const templates =
          await notifications.notificationsToTemplates.find(links);
        expect(templates).toHaveLength(1);
        await expect(
          notifications.template.findById({ id: templates[0].templateId }),
        ).resolves.toMatchObject({
          variant: "generate-telegram-social-module-message-created",
        });
      };
      await expectText(message);
      const rateId = randomUUID();
      const taskId = "40e028a9-9f4b-4286-9791-71c299f18524";
      const priceKey = "a".repeat(64);
      const ratePrompt = {
        ...message,
        id: rateId,
        description: "Подтвердите тариф.",
        workReplyKey: customerWorkRatePromptKey(taskId, 1, priceKey),
        metadata: { customerWorkRatePrompt: { taskId, priceKey } },
        interaction: {
          inline_keyboard: [
            [
              {
                text: "Подтвердить тариф",
                callback_data: customerWorkRateCallback(rateId),
              },
            ],
          ],
        },
      };
      await expectText(ratePrompt);
      owner.mockResolvedValue([]);
      const foreign = { ...message, id: randomUUID() };
      await delivery.queue({ ...input, message: foreign });
      expect(await lookup(foreign.id)).toBeFalsy();
      owner.mockResolvedValue([{ subjectId: "customer" }]);
      thread.mockResolvedValue({ ...telegramThread, metadata: {} });
      const unlinked = { ...message, id: randomUUID() };
      await delivery.queue({ ...input, message: unlinked });
      expect(await lookup(unlinked.id)).toBeFalsy();
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  } finally {
    send.mockRestore();
  }
});

it.each([
  { binding: "support", account: "27" },
  { binding: "original order", account: "23" },
])(
  "queues a staff reply once for the buyer linked through the $binding",
  async ({ binding, account }) => {
    const subject = configureSubjectRecordAccess(createAppAssembly());
    const notifications = subject.modules.notification;
    const send = jest
      .spyOn(notifications.notification, "send")
      .mockResolvedValue(null);
    const rollback = new Error("Discard support notifications");
    try {
      await withConsistencyTransaction(getDrizzle({}), async () => {
        const owner = jest.fn().mockResolvedValue([{ subjectId: "buyer" }]);
        const primary = jest
          .fn()
          .mockResolvedValue([
            { metadata: { telegramStorefrontChatId: "23" } },
          ]);
        const delivery = new Service({
          module: {
            identity: { find: async () => [{ id: "buyer-telegram" }] },
            subjectsToIdentities: { find: owner },
          },
          customerWork: {
            orderSupport: {
              taskForThread: async () => ({
                task: { id: "task", orderId: "order", customerId: "buyer" },
              }),
            },
          },
          modules: {
            social: {
              chat: { findById: async () => ({ variant: "customer-work" }) },
              chatsToCrmModuleTasks: {
                channels: async () => [{ threadId: "primary" }],
              },
              thread: {
                findById: async () => ({
                  id: "support",
                  variant: SUPPORT_THREAD_VARIANT,
                  metadata: {
                    telegramStorefrontChatId: binding === "support" ? "27" : "",
                  },
                }),
                find: primary,
              },
            },
            notification: notifications,
          },
        } as unknown as ConstructorParameters<typeof Service>[0]);
        const interaction = {
          inline_keyboard: [
            [{ text: "Мои заказы", callback_data: "sf:orders" }],
          ],
        };
        const deliver = async (customerId = "buyer") => {
          const message: Message = {
            id: randomUUID(),
            description: "Уже проверяем вопрос.",
            interaction,
            variant: "customer-work",
            title: null,
            subtitle: null,
            metadata: null,
            workReplyKey: null,
            sourceSystemId: null,
            className: null,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          const input = {
            customerId,
            chatId: "chat",
            threadId: "support",
            message,
          };
          await delivery.queue(input);
          await delivery.queue(input);
          return notifications.notification.findById({ id: message.id });
        };
        const queued = await deliver();
        expect(queued).toMatchObject({
          reciever: account,
          attachments: [],
          data: {
            socialModule: {
              message: {
                description: "Заказ / Order order\n\nУже проверяем вопрос.",
                interaction,
              },
            },
          },
        });
        await expect(
          notifications.topicsToNotifications.find(
            criteria({ notificationId: queued!.id }),
          ),
        ).resolves.toHaveLength(1);
        owner.mockResolvedValue([{ subjectId: "another-buyer" }]);
        expect(await deliver()).toBeFalsy();
        expect(await deliver("another-buyer")).toBeFalsy();
        owner.mockResolvedValue([]);
        expect(await deliver()).toBeFalsy();
        if (binding === "original order") {
          owner.mockResolvedValue([{ subjectId: "buyer" }]);
          primary.mockResolvedValue(
            ["23", "27"].map((telegramStorefrontChatId) => ({
              metadata: { telegramStorefrontChatId },
            })),
          );
          expect(await deliver()).toBeFalsy();
        }
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    } finally {
      send.mockRestore();
    }
  },
);
