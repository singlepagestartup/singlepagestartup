import { randomUUID } from "node:crypto";
import type { IModel } from "@sps/notification/models/notification/sdk/model";
import { MessageNotification } from "./message-notification";

function fixture(online: boolean) {
  const recipient = {
    subjectId: randomUUID(),
    profileId: randomUUID(),
    messageId: randomUUID(),
    chatId: randomUUID(),
    threadId: randomUUID(),
  };
  const deliveries = new Map<string, IModel>();
  const canNotifyHuman = jest.fn(async () => true);
  const notification = {
    withDeliveryLock: jest.fn((_id, work) => work()),
    findById: jest.fn(async ({ id }) => deliveries.get(id)),
    createDelivery: jest.fn(async (data) => {
      if (!deliveries.has(data.id))
        deliveries.set(data.id, { status: "new", ...data });
    }),
    update: jest.fn(async ({ id, data }) =>
      Object.assign(deliveries.get(id)!, data),
    ),
    find: jest.fn(async ({ params }) =>
      [...deliveries.values()].filter((row) =>
        params.filters.and.every(
          (filter: { column: keyof IModel; value: unknown }) =>
            row[filter.column] === filter.value,
        ),
      ),
    ),
    send: jest.fn(async ({ id }) => {
      deliveries.get(id)!.status = "sent";
    }),
  };
  const template = { find: jest.fn(async () => [{ id: "template" }]) };
  const topic = { find: jest.fn(async () => [{ id: "topic" }]) };
  const relations = { findOrCreate: jest.fn() };
  const identities = {
    notificationEmail: jest.fn(
      async (): Promise<string | undefined> => "buyer@example.test",
    ),
  };
  const subject = {
    messageDelivery: { canNotifyHuman },
    module: { subjectsToIdentities: identities },
    modules: {
      notification: {
        notification,
        topic,
        template,
        topicsToNotifications: relations,
        notificationsToTemplates: relations,
      },
    },
  };
  const sockets = { send: jest.fn(async () => online) };
  const service = new MessageNotification(
    subject as never,
    sockets,
    "sender@example.test",
  );
  return {
    recipient,
    deliveries,
    canNotifyHuman,
    service,
    sockets,
    notification,
    identities,
    template,
    relations,
  };
}

it("records an online delivery once and skips external mail when the socket later closes", async () => {
  const f = fixture(true);
  await f.service.deliver(f.recipient);
  f.sockets.send.mockResolvedValue(false);
  await f.service.deliver(f.recipient);
  expect(f.sockets.send).toHaveBeenCalledTimes(1);
  expect(f.sockets.send).toHaveBeenCalledWith(f.recipient.subjectId, {
    slug: "chat-message",
    subjectId: f.recipient.subjectId,
    messageId: f.recipient.messageId,
    chatId: f.recipient.chatId,
    threadId: f.recipient.threadId,
  });
  expect([...f.deliveries.values()]).toHaveLength(1);
  expect([...f.deliveries.values()][0]).toMatchObject({
    status: "sent",
    variant: "in-app",
    reciever: f.recipient.subjectId,
  });
  expect(f.identities.notificationEmail).not.toHaveBeenCalled();
  expect(f.notification.send).not.toHaveBeenCalled();
});

it("queues one content-email with only the thread link for an offline recipient", async () => {
  const f = fixture(false);
  await f.service.deliver(f.recipient);
  await f.service.deliver(f.recipient);
  expect([...f.deliveries.values()]).toHaveLength(1);
  expect([...f.deliveries.values()][0]).toMatchObject({
    reciever: "buyer@example.test",
    data: {
      url: expect.stringMatching(
        `/social/chats/${f.recipient.chatId}/threads/${f.recipient.threadId}$`,
      ),
    },
  });
  expect(f.relations.findOrCreate).toHaveBeenCalledTimes(2);
  expect(f.notification.send).toHaveBeenCalledTimes(1);
});

it("keeps an offline notice without email and replays only the recipient's still unread message", async () => {
  const f = fixture(false);
  f.identities.notificationEmail.mockResolvedValue(undefined);
  await f.service.deliver(f.recipient);
  const [delivery] = f.deliveries.values();
  expect(delivery).toMatchObject({
    status: "new",
    variant: "in-app",
    reciever: f.recipient.subjectId,
    sourceSystemId: f.recipient.messageId,
  });
  f.sockets.send.mockClear().mockResolvedValue(true);
  await f.service.resume(randomUUID());
  expect(f.sockets.send).not.toHaveBeenCalled();
  await f.service.resume(f.recipient.subjectId);
  await f.service.resume(f.recipient.subjectId);
  expect(f.canNotifyHuman).toHaveBeenCalledWith(f.recipient);
  expect(f.sockets.send).toHaveBeenCalledTimes(1);
  expect(delivery.status).toBe("sent");
  expect(f.notification.send).not.toHaveBeenCalled();
});

it("rechecks the original recipient before giving an offline message to the email channel", async () => {
  const f = fixture(false);
  f.canNotifyHuman.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  await f.service.deliver(f.recipient);
  expect([...f.deliveries.values()][0].status).toBe("cancelled");
  expect(f.notification.send).not.toHaveBeenCalled();
});

it("discards a stale notice, then delivers another authorized notification for the same subject", async () => {
  const f = fixture(false);
  f.template.find.mockResolvedValue([]);
  await f.service.deliver(f.recipient);
  await f.service.deliver({ ...f.recipient, messageId: randomUUID() });
  f.canNotifyHuman.mockResolvedValueOnce(false);
  f.sockets.send.mockClear().mockResolvedValue(true);
  await f.service.resume(f.recipient.subjectId);
  expect([...f.deliveries.values()].map((item) => item.status)).toEqual([
    "cancelled",
    "sent",
  ]);
  expect(f.sockets.send).toHaveBeenCalledTimes(1);
  expect(f.notification.send).not.toHaveBeenCalled();
});
