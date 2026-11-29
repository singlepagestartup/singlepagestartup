import { consistencyContext } from "@sps/shared-backend-api";
import { Service } from ".";

it("queues one private file per recipient and publishes the keyboard after the transaction commits", async () => {
  const topic = Object.create(Service.prototype) as Service;
  const findTopic = jest
    .spyOn(topic, "find")
    .mockResolvedValue([{ id: "information" }] as never);
  const linkTopic = jest.fn();
  const linkTemplate = jest.fn();
  const notification = {
    module: {
      template: { find: jest.fn().mockResolvedValue([{ id: "template" }]) },
      notificationsToTemplates: { findOrCreate: linkTemplate },
    },
    createDelivery: jest.fn().mockResolvedValue({ id: "message" }),
    telegramDocument: jest
      .fn()
      .mockReturnValue({ type: "telegram-document", url: "signed" }),
    send: jest.fn(),
  };
  Object.defineProperty(topic, "module", {
    value: { notification, topicsToNotifications: { findOrCreate: linkTopic } },
  });
  const commitEffects: Array<() => Promise<void>> = [];
  const interaction = {
    inline_keyboard: [[{ text: "Каталог", callback_data: "sf:catalog:0" }]],
  };
  await consistencyContext.run(
    {
      database: {},
      dependencies: new Map(),
      resources: new Set(),
      complete: true,
      isCovered: async () => false,
      commitEffects,
    },
    () =>
      topic.queueConversationReply({
        messageId: "message",
        destination: { provider: "telegram", account: "27" },
        label: "Консультация",
        description: "Какая услуга вам нужна?",
        interaction,
        fileIds: ["file", "file"],
      }),
  );
  expect(findTopic).toHaveBeenCalled();
  expect(notification.telegramDocument).toHaveBeenCalledTimes(1);
  expect(notification.telegramDocument).toHaveBeenCalledWith(
    "message",
    "27",
    "file",
  );
  expect(notification.createDelivery).toHaveBeenCalledWith({
    id: "message",
    reciever: "27",
    attachments: [{ type: "telegram-document", url: "signed" }],
    data: {
      socialModule: {
        message: {
          description: "Консультация\n\nКакая услуга вам нужна?",
          interaction,
        },
        thread: undefined,
      },
    },
  });
  expect(linkTemplate).toHaveBeenCalledWith({
    data: { notificationId: "message", templateId: "template" },
  });
  expect(linkTopic).toHaveBeenCalledWith({
    data: { notificationId: "message", topicId: "information" },
  });
  expect(notification.send).not.toHaveBeenCalled();
  expect(commitEffects).toHaveLength(1);
  await commitEffects[0]();
  expect(notification.send).toHaveBeenCalledWith({ id: "message" });
});
