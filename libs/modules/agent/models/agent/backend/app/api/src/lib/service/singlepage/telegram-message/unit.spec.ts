jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_JWT_SECRET: "test-telegram-reply",
  RBAC_SECRET_KEY: "test-system-key",
}));

jest.mock("@sps/rbac/models/subject/sdk/server", () => ({
  api: {
    socialModuleChatFindByIdThreadFind: jest.fn(),
    socialModuleChatFindByIdThreadCreate: jest.fn(),
  },
}));

import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import { Service } from "../index";
import {
  TelegramMessage,
  telegramCommandSender,
  telegramReplySource,
} from "./index";

interface IQueuedMessage {
  key: string;
  payload: string;
  receipt: string | null;
  startedAt: Date | null;
  leaseUntil: Date | null;
  finishedAt: Date | null;
}

function fixture(description: string, personal = false) {
  const author = { id: "human-profile", variant: "telegram" };
  const bot = {
    id: "bot-profile",
    slug: personal ? "personal-ai" : "telegram-bot",
    variant: personal ? "artificial-intelligence" : "agent",
  };
  const scope = {
    telegram: true,
    audio: "ready",
    publishedAt: "2026-01-01",
    chatId: "chat",
    threadId: "thread",
    system: false,
    task: undefined as unknown,
    message: { id: "message", description, variant: "default", metadata: {} },
    authors: [author.id],
    visibleProfiles: new Map([
      [author.id, author.variant],
      [bot.id, bot.variant],
    ]),
    profiles: new Map([
      ["buyer", [author.id]],
      ["recipient", [bot.id]],
    ]),
  };
  const rows = new Map<string, IQueuedMessage>();
  const queue = {
    states: jest.fn(async (_id: string, [key]: string[]) =>
      rows.has(key) ? [rows.get(key)!] : [],
    ),
    publish: jest.fn(
      async ({ key, payload }: { key: string; payload: string }) => {
        if (!rows.has(key))
          rows.set(key, {
            key,
            payload,
            receipt: null,
            startedAt: null,
            leaseUntil: null,
            finishedAt: null,
          });
      },
    ),
    reserve: jest.fn(
      async ({
        schedule,
      }: {
        schedule: {
          keys: string[];
          select: (
            states: IQueuedMessage[],
            now: Date,
          ) => { key: string; previous: string | null }[];
        };
      }) => {
        const row = rows.get(schedule.keys[0])!;
        if (!schedule.select([row], new Date()).length) return [];
        row.receipt = "lease";
        row.leaseUntil = new Date(Date.now() + 60_000);
        return [{ key: row.key, payload: row.payload }];
      },
    ),
    start: jest.fn(async ({ key }: { key: string }) => {
      rows.get(key)!.startedAt = new Date();
      return true;
    }),
    renew: jest.fn(async ({ key }: { key: string }) => {
      rows.get(key)!.leaseUntil = new Date(0);
      return true;
    }),
    checkpoint: jest.fn(async ({ key }: { key: string }, value: string) => {
      rows.get(key)!.payload = value;
      return true;
    }),
    acknowledge: jest.fn(async ({ key }: { key: string }) => {
      rows.get(key)!.finishedAt = new Date();
      return true;
    }),
  };
  const subject = {
    handleMessage: jest.fn(),
    messageDelivery: { scope: jest.fn(async () => scope) },
    findById: jest.fn(async ({ id }: { id: string }) => ({
      id,
      variant: personal && id === "recipient" ? "agent" : "default",
    })),
    me: jest.fn(async () => ({ id: "buyer", variant: "default" })),
  };
  const role = {
    find: jest.fn(async () => [
      { slug: "required-telegram-channel-subscriber", id: "subscriber" },
    ]),
  };
  const memberships = {
    find: jest.fn(async (): Promise<{ roleId: string }[]> => []),
  };
  const agent = Object.create(Service.prototype) as Service;
  Object.defineProperty(agent, "modules", {
    value: {
      rbac: { subject, role, subjectsToRoles: memberships },
      social: {
        chat: {
          findById: jest.fn(async () => ({ id: "chat", variant: "telegram" })),
        },
        profile: {
          findById: jest.fn(async () => author),
          find: jest.fn(async () => [bot]),
        },
      },
      broadcast: {
        channel: {
          findBySlug: jest.fn(async () => ({ id: "private-channel" })),
          findOrCreateBySlug: jest.fn(async () => ({ id: "private-channel" })),
          queue,
        },
      },
    },
  });
  Object.defineProperty(
    agent,
    "getTelegramRequiredSubscriptionChannelConfiguration",
    { value: () => ({ isConfigured: true }) },
  );
  const editor = jest.fn(
    async (): Promise<{ editor?: string } | undefined> => undefined,
  );
  Object.defineProperty(agent, "telegramConversationRuntime", {
    value: { get: editor },
  });
  const action = jest
    .spyOn(agent, "agentSocialModuleProfileHandler")
    .mockResolvedValue(undefined);
  const delivery = new TelegramMessage(agent);
  subject.handleMessage.mockImplementation((id: string, messageId: string) =>
    delivery.handle(id, messageId),
  );
  return {
    agent,
    scope,
    queue,
    subject,
    editor,
    action,
    delivery,
    memberships,
  };
}

describe("Telegram message operations for one eligible Subject", () => {
  it("uses the current scope and makes a read-only command once across concurrent delivery and replay", async () => {
    const f = fixture("/help");
    const keys = new Set<string>();
    f.action.mockImplementation(async () => {
      keys.add(telegramReplySource()!);
    });
    await f.delivery.handleRequest("message", "buyer", "request-bearer");
    expect(f.subject.handleMessage).not.toHaveBeenCalled();
    await Promise.all([
      f.delivery.handle("recipient", "message"),
      f.delivery.handle("recipient", "message"),
    ]);
    await f.delivery.handle("recipient", "message");
    expect(f.action).toHaveBeenCalledTimes(1);
    expect(keys.size).toBe(1);
    expect(f.action).toHaveBeenCalledWith(
      expect.objectContaining({
        socialModuleThreadId: "thread",
        socialModuleMessage: f.scope.message,
      }),
      expect.objectContaining({ id: "recipient" }),
    );
    expect(f.queue.publish).toHaveBeenCalledWith({
      channelId: "private-channel",
      key: "recipient:message",
      payload: "{}",
      announce: false,
    });
    expect(f.subject.me).not.toHaveBeenCalled();
  });

  it("reuses the reply key when recovery follows a partial send and a system-marked input", async () => {
    const f = fixture("/help");
    const outputs = new Set<string>();
    f.action.mockImplementation(async () => {
      outputs.add(telegramReplySource()!);
      f.scope.system = true;
    });
    f.action.mockImplementationOnce(async () => {
      outputs.add(telegramReplySource()!);
      f.scope.system = true;
      throw Error("temporary send failure");
    });
    await expect(f.delivery.handle("recipient", "message")).rejects.toThrow(
      "temporary send failure",
    );
    await f.delivery.handle("recipient", "message");
    expect(f.action).toHaveBeenCalledTimes(2);
    expect(outputs.size).toBe(1);
    expect(f.queue.acknowledge).toHaveBeenCalledTimes(1);
  });

  it("acknowledges a completed operation after an exception without repeating the command", async () => {
    const f = fixture("/help");
    f.queue.acknowledge.mockRejectedValueOnce(
      Error("temporary receipt failure"),
    );
    await expect(f.delivery.handle("recipient", "message")).rejects.toThrow(
      "temporary receipt failure",
    );
    await f.delivery.handle("recipient", "message");
    expect(f.action).toHaveBeenCalledTimes(1);
  });

  it("runs a privileged command only during its sender's authenticated transport request", async () => {
    const f = fixture("/thread_rename New title");
    f.action.mockImplementation(async () => {
      expect(telegramCommandSender("buyer")).toBe("original-buyer-token");
      expect(() => telegramCommandSender("outsider")).toThrow("Forbidden");
    });
    await f.delivery.handle("recipient", "message");
    await f.delivery.handleRequest("message", "outsider", "foreign");
    f.subject.me.mockResolvedValueOnce({ id: "other", variant: "default" });
    await f.delivery.handleRequest("message", "buyer", "mismatched");
    expect(f.action).not.toHaveBeenCalled();
    await f.delivery.handleRequest("message", "buyer", "original-buyer-token");
    await f.delivery.handleRequest("message", "buyer", "original-buyer-token");
    expect(f.action).toHaveBeenCalledTimes(1);
    expect(f.subject.handleMessage).toHaveBeenCalledWith(
      "recipient",
      "message",
    );
    expect(
      JSON.stringify([
        ...f.queue.publish.mock.calls,
        ...f.queue.checkpoint.mock.calls,
      ]),
    ).not.toContain("token");
    expect(telegramCommandSender("buyer")).toBeUndefined();
  });

  it("resumes a thread creation whose reply failed without creating a second topic", async () => {
    const f = fixture("/thread_new Test");
    const threads: { slug: string; title: string }[] = [];
    const list =
      rbacModuleSubjectApi.socialModuleChatFindByIdThreadFind as jest.Mock;
    const create =
      rbacModuleSubjectApi.socialModuleChatFindByIdThreadCreate as jest.Mock;
    list.mockImplementation(async () => threads);
    create.mockImplementation(async ({ data }) => {
      threads.push(data);
      return data;
    });
    const reply = jest
      .fn()
      .mockRejectedValueOnce(Error("temporary reply error"))
      .mockResolvedValue(undefined);
    Object.defineProperty(f.agent, "telegramBotReplyMessageCreate", {
      value: reply,
    });
    f.action.mockImplementation(async (input) => {
      await (f.agent as any).telegramBotThreadCreateMessageCreate({
        ...input,
        args: "Test",
      });
    });
    await expect(
      f.delivery.handleRequest("message", "buyer", "original"),
    ).rejects.toThrow("temporary reply error");
    await f.delivery.handleRequest("message", "buyer", "original");
    expect(list).toHaveBeenCalledTimes(2);
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "buyer",
        socialModuleChatId: "chat",
        data: {
          title: "Test",
          slug: expect.stringMatching(/^telegram-thread-/),
        },
        options: { headers: { Authorization: "Bearer original" } },
      }),
    );
    expect(reply).toHaveBeenCalledTimes(2);
  });

  it("isolates an active editor by sender, thread and chat, and leaves unrelated text alone", async () => {
    const f = fixture("Updated name");
    await f.delivery.handleRequest("message", "buyer", "original");
    expect(f.subject.handleMessage).not.toHaveBeenCalled();
    f.editor.mockResolvedValue({ editor: "edit" });
    await f.delivery.handle("recipient", "message");
    await f.delivery.handleRequest("message", "buyer", "original");
    expect(f.editor).toHaveBeenCalledWith({
      chatId: "chat",
      threadId: "thread",
      senderProfileId: "human-profile",
    });
    expect(f.action).toHaveBeenCalledTimes(1);
  });

  it("emits the existing subscription notice once and performs no work for members", async () => {
    const f = fixture("Hello", true);
    f.memberships.find.mockResolvedValueOnce([{ roleId: "subscriber" }]);
    await f.delivery.handle("recipient", "message");
    expect(f.action).not.toHaveBeenCalled();
    await f.delivery.handle("recipient", "message");
    await f.delivery.handle("recipient", "message");
    expect(f.action).toHaveBeenCalledTimes(1);
    expect(f.subject.me).not.toHaveBeenCalled();
  });

  it("ignores web, CRM, unknown recipient, own messages, automatic authors, pending audio and unstarted system inputs", async () => {
    const f = fixture("/help");
    f.scope.telegram = false;
    await f.delivery.handle("recipient", "message");
    f.scope.telegram = true;
    f.scope.task = { id: "crm" };
    await f.delivery.handle("recipient", "message");
    f.scope.task = undefined;
    await f.delivery.handle("outsider", "message");
    await f.delivery.handle("buyer", "message");
    f.scope.visibleProfiles.set("human-profile", "artificial-intelligence");
    await f.delivery.handle("recipient", "message");
    f.scope.visibleProfiles.set("human-profile", "telegram");
    f.scope.audio = "waiting";
    await f.delivery.handle("recipient", "message");
    f.scope.audio = "ready";
    f.scope.system = true;
    await f.delivery.handle("recipient", "message");
    expect(f.queue.publish).not.toHaveBeenCalled();
    expect(f.action).not.toHaveBeenCalled();
  });
});
