import { Service } from "../index";
import { api as notificationModuleNotificationApi } from "@sps/notification/models/notification/sdk/server";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_SECRET_KEY: "synthetic",
}));
jest.mock("@sps/notification/models/notification/sdk/server", () => ({
  api: { update: jest.fn(), delete: jest.fn() },
}));

function fixture() {
  const agent = Object.create(Service.prototype) as Service;
  const receipt = {
    id: "social",
    reciever: "-29",
    data: {
      telegramTopicRequired: true,
      socialModule: {
        placement: { chatId: "group", threadId: "native" },
        thread: { sourceSystemId: "42" },
      },
    },
  };
  const current = {
    id: "social",
    description: "Latest saved version",
    sourceSystemId: "web-retry-key",
    interaction: { inline_keyboard: [] },
  };
  const findReceipt = jest.fn().mockResolvedValue(receipt);
  const old = jest.fn();
  const placement = jest.fn().mockResolvedValue([{ threadId: "native" }]);
  Object.defineProperty(agent, "modules", {
    value: {
      notification: { notification: { findById: findReceipt, find: old } },
      social: {
        message: { findById: jest.fn().mockResolvedValue(current) },
        threadsToMessages: { find: placement },
      },
    },
  });
  const update = () =>
    agent.notificationMessageUpdate({
      socialModuleChat: {
        id: "group",
        variant: "telegram",
        sourceSystemId: "-29",
      },
      socialModuleMessage: { id: "social", description: "Stale action text" },
    } as never);
  const remove = () =>
    agent.notificationMessageDelete({
      chatId: "group",
      chatSourceSystemId: "-29",
      messageId: "social",
      messageSourceSystemId: "wire-id",
    });
  return { findReceipt, old, receipt, placement, update, remove };
}

beforeEach(() => jest.clearAllMocks());
it("updates the original topic receipt from current Social content and preserves its topic", async () => {
  const f = fixture();
  await f.update();
  expect(f.findReceipt).toHaveBeenCalledWith({ id: "social" });
  expect(notificationModuleNotificationApi.update).toHaveBeenCalledWith(
    expect.objectContaining({
      id: "social",
      data: {
        data: {
          ...f.receipt.data,
          socialModule: {
            ...f.receipt.data.socialModule,
            message: {
              description: "Latest saved version",
              interaction: { inline_keyboard: [] },
            },
          },
        },
      },
    }),
  );
  await f.remove();
  expect(notificationModuleNotificationApi.delete).toHaveBeenCalledWith(
    expect.objectContaining({ id: "social" }),
  );
  expect(f.old).not.toHaveBeenCalled();
});
it("does not copy an edit from another thread or change a work receipt or a different Telegram account", async () => {
  const f = fixture();
  f.placement.mockResolvedValue([{ threadId: "private" }]);
  await f.update();
  for (const receipt of [
    { ...f.receipt, reciever: "-303" },
    { ...f.receipt, data: { socialModule: {} } },
  ]) {
    f.findReceipt.mockResolvedValue(receipt);
    await f.update();
    await f.remove();
  }
  expect(notificationModuleNotificationApi.update).not.toHaveBeenCalled();
  expect(notificationModuleNotificationApi.delete).not.toHaveBeenCalled();
});
