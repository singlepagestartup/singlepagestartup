import { TelegramButtons } from "./buttons";
import { TelegramMessageDelivery } from "./message-delivery";

describe("Telegram button audience", () => {
  afterEach(() => jest.restoreAllMocks());

  it.each([
    ["training task", { task: { variant: "training" } }],
    ["support", { support: true }],
    ["unavailable thread", null],
    ["another topic", { threadId: "other-topic" }],
    ["ordinary user message", { system: false }],
    [
      "bot clicking its own message",
      { profiles: new Map([["sender", ["bot"]]]) },
    ],
    ["bot acting as the human profile", { authors: ["human"] }],
  ])(
    "rejects a control from %s before recording an action",
    async (_label, changes) => {
      const placement = {
        chatId: "group",
        threadId: "topic",
        profileId: "human",
      };
      const state = changes && {
        ...placement,
        telegram: true,
        system: true,
        message: {},
        authors: ["bot"],
        profiles: new Map([
          ["sender", ["human"]],
          ["operator", ["bot"]],
        ]),
        ...(changes as object),
      };
      const subject = {
        me: jest.fn().mockResolvedValue({ id: "sender", variant: "default" }),
        module: {
          identity: { find: jest.fn().mockResolvedValue([{ id: "identity" }]) },
          subjectsToIdentities: {
            find: jest.fn().mockResolvedValue([{ subjectId: "sender" }]),
          },
        },
        modules: {
          notification: {
            notification: {
              findTelegramReplyDelivery: jest.fn().mockResolvedValue({
                id: "message",
                status: "sent",
                reciever: "-100",
                data: {
                  socialModule: { placement, thread: { sourceSystemId: "71" } },
                },
              }),
            },
          },
        },
        messageDelivery: { scope: jest.fn().mockResolvedValue(state) },
        handleChatInput: jest.fn(),
        chatInput: { persist: jest.fn() },
      };
      jest
        .spyOn(TelegramMessageDelivery.prototype, "destination")
        .mockResolvedValue({ account: "-100", topic: "71" });
      const buttons = new TelegramButtons(subject as never);
      const adapter = { accepts: jest.fn(), run: jest.fn() };
      buttons.configure(adapter);
      await expect(
        buttons.record(
          "sender",
          placement,
          {
            callbackId: "cb",
            fromId: "1",
            chatId: "-100",
            messageId: "3",
            topicId: "71",
            value: "command_help",
          },
          "request-token",
        ),
      ).rejects.toThrow("unavailable");
      expect(subject.messageDelivery.scope).toHaveBeenCalledWith("message");
      expect(subject.chatInput.persist).not.toHaveBeenCalled();
      expect(subject.handleChatInput).not.toHaveBeenCalled();
      expect(adapter.run).not.toHaveBeenCalled();
    },
  );
});
