/**
 * BDD Suite: thread actions.
 * Given a chat and a selected thread,
 * When a client posts an action,
 * Then the action belongs to the correct thread and server-only actions are refused.
 */
const mockSocialModuleActionCreate = jest.fn();
const mockSocialModuleChatsToActionsCreate = jest.fn();
const mockSocialModuleThreadsToActionsCreate = jest.fn();
const mockSocialModuleProfilesToActionsCreate = jest.fn();
const mockAuthorization = jest.fn();
const CONFIGURED_SECRET = "test-rbac-secret-key";
let mockConfiguredSecret: string | undefined = CONFIGURED_SECRET;

jest.mock("@sps/shared-utils", () => ({
  RBAC_JWT_SECRET: "test-rbac-jwt-secret",
  get RBAC_SECRET_KEY() {
    return mockConfiguredSecret;
  },
}));

jest.mock("@sps/backend-utils", () => ({
  ...jest.requireActual("@sps/backend-utils/rbac-secret"),
  authorization: (...args: unknown[]) => mockAuthorization(...args),
  getHttpErrorType: (error: Error) => ({
    status: 400,
    message: error.message,
    details: null,
  }),
}));

jest.mock("@sps/social/models/action/sdk/server", () => ({
  api: {
    create: (...args: unknown[]) => mockSocialModuleActionCreate(...args),
  },
}));

jest.mock("@sps/social/relations/chats-to-actions/sdk/server", () => ({
  api: {
    create: (...args: unknown[]) =>
      mockSocialModuleChatsToActionsCreate(...args),
  },
}));

jest.mock("@sps/social/relations/threads-to-actions/sdk/server", () => ({
  api: {
    create: (...args: unknown[]) =>
      mockSocialModuleThreadsToActionsCreate(...args),
  },
}));

jest.mock("@sps/social/relations/profiles-to-actions/sdk/server", () => ({
  api: {
    create: (...args: unknown[]) =>
      mockSocialModuleProfilesToActionsCreate(...args),
  },
}));

import { Hono } from "hono";
import { Handler } from "./create";

describe("Given: thread-scoped social action create", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockConfiguredSecret = CONFIGURED_SECRET;
    mockAuthorization.mockReturnValue(undefined);

    mockSocialModuleActionCreate.mockResolvedValue({
      id: "action-1",
      payload: {
        type: "update",
      },
    });
    mockSocialModuleChatsToActionsCreate.mockResolvedValue({});
    mockSocialModuleThreadsToActionsCreate.mockResolvedValue({});
    mockSocialModuleProfilesToActionsCreate.mockResolvedValue({});
  });

  it.each([
    [{ variant: "typing" }, "Use the thread typing endpoint"],
    [
      { payload: { telegram: { callback_query: { data: "command_help" } } } },
      "Use the Telegram conversation button",
    ],
    [
      { variant: "ai-execution", payload: { phase: "reply_generation" } },
      "Only the reply worker",
    ],
  ] as const)("reserves server-managed actions %j", async (data, error) => {
    const handler = new Handler({} as never);
    const context = {
      header: jest.fn(),
      req: {
        param: () => "id",
        parseBody: async () => ({
          data: JSON.stringify(data),
        }),
      },
    };
    await expect(handler.execute(context as never, jest.fn())).rejects.toThrow(
      error,
    );
    expect(mockSocialModuleActionCreate).not.toHaveBeenCalled();
  });

  const nativeButton = {
    callbackId: "callback-1",
    value: "command_help",
  };

  function createNativeButtonRoute() {
    const record = jest.fn().mockResolvedValue({ id: "action-1" });
    const handler = new Handler({ telegramButtons: { record } } as never);
    const app = new Hono();
    app.post(
      "/:id/profiles/:socialModuleProfileId/chats/:socialModuleChatId/actions",
      (c, next) => handler.execute(c, next),
    );
    return { app, record };
  }

  function requestNativeButton(app: Hono, headers: HeadersInit = {}) {
    const body = new FormData();
    body.set(
      "data",
      JSON.stringify({ socialModuleThreadId: "thread-1", nativeButton }),
    );
    return app.request("/subject-1/profiles/profile-1/chats/chat-1/actions", {
      method: "POST",
      headers,
      body,
    });
  }

  it("records a native Telegram button with both the caller JWT and the matching operator header", async () => {
    mockAuthorization.mockReturnValue("signed-subject-jwt");
    const { app, record } = createNativeButtonRoute();

    const response = await requestNativeButton(app, {
      "X-RBAC-SECRET-KEY": CONFIGURED_SECRET,
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { id: "action-1" } });
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(record).toHaveBeenCalledWith(
      "subject-1",
      { profileId: "profile-1", chatId: "chat-1", threadId: "thread-1" },
      nativeButton,
      "signed-subject-jwt",
    );
  });

  it.each([
    {
      name: "wrong operator",
      configured: CONFIGURED_SECRET,
      presented: "wrong-secret",
      token: "signed-subject-jwt",
    },
    {
      name: "missing operator",
      configured: CONFIGURED_SECRET,
      presented: "",
      token: "signed-subject-jwt",
    },
    {
      name: "unconfigured operator",
      configured: undefined,
      presented: CONFIGURED_SECRET,
      token: "signed-subject-jwt",
    },
    {
      name: "missing JWT",
      configured: CONFIGURED_SECRET,
      presented: CONFIGURED_SECRET,
      token: undefined,
    },
  ])(
    "refuses a native Telegram button with $name",
    async ({ configured, presented, token }) => {
      mockConfiguredSecret = configured;
      mockAuthorization.mockReturnValue(token);
      const { app, record } = createNativeButtonRoute();

      const response = await requestNativeButton(app, {
        "X-RBAC-SECRET-KEY": presented,
      });

      expect(response.status).toBeGreaterThanOrEqual(400);
      expect(record).not.toHaveBeenCalled();
    },
  );

  /**
   * BDD Scenario: action create uses raw query thread id.
   *
   * Given: parsed query middleware does not expose socialModuleThreadId.
   * When: socialModuleThreadId is present in the raw request query.
   * Then: the action is linked to that thread and not stored as threadless.
   */
  it("When: creating action by thread Then: creates thread action relation", async () => {
    const service = {
      socialModuleChatLifecycleAssertThreadBelongsToChat: jest
        .fn()
        .mockResolvedValue(undefined),
      modules: {
        social: {
          threadsToMessages: {
            find: jest.fn(),
          },
          chatsToThreads: {
            find: jest.fn(),
          },
        },
      },
    };
    const handler = new Handler(service as any);
    const context = {
      req: {
        param: jest.fn((name: string) => {
          return {
            id: "subject-1",
            socialModuleProfileId: "profile-1",
            socialModuleChatId: "chat-1",
          }[name];
        }),
        query: jest.fn((name?: string) => {
          if (name === "socialModuleThreadId") {
            return "thread-1";
          }

          return undefined;
        }),
        parseBody: jest.fn().mockResolvedValue({
          data: JSON.stringify({
            payload: {
              type: "update",
              message: {
                id: "message-1",
              },
            },
          }),
        }),
      },
      json: jest.fn((payload: unknown) => payload),
    };

    const result = await handler.execute(context as any, jest.fn());

    expect(
      service.socialModuleChatLifecycleAssertThreadBelongsToChat,
    ).toHaveBeenCalledWith({
      socialModuleChatId: "chat-1",
      socialModuleThreadId: "thread-1",
    });
    expect(
      service.modules.social.threadsToMessages.find,
    ).not.toHaveBeenCalled();
    expect(mockSocialModuleActionCreate).toHaveBeenCalledWith({
      data: {
        payload: {
          type: "update",
          message: {
            id: "message-1",
          },
        },
      },
      options: {
        headers: {
          "X-RBAC-SECRET-KEY": "test-rbac-secret-key",
        },
      },
    });
    expect(mockSocialModuleChatsToActionsCreate).toHaveBeenCalledWith({
      data: {
        actionId: "action-1",
        chatId: "chat-1",
      },
      options: {
        headers: {
          "X-RBAC-SECRET-KEY": "test-rbac-secret-key",
        },
      },
    });
    expect(mockSocialModuleThreadsToActionsCreate).toHaveBeenCalledWith({
      data: {
        actionId: "action-1",
        threadId: "thread-1",
      },
      options: {
        headers: {
          "X-RBAC-SECRET-KEY": "test-rbac-secret-key",
        },
      },
    });
    expect(result).toEqual({
      data: {
        id: "action-1",
        payload: {
          type: "update",
        },
      },
    });
  });

  /**
   * BDD Scenario: action create uses body thread id.
   *
   * Given: ordinary action data carries socialModuleThreadId next to payload.
   * When: the action create endpoint persists the action.
   * Then: socialModuleThreadId creates threads-to-actions and is not stored in the action payload.
   */
  it("When: creating action with body thread id Then: links action without persisting thread id", async () => {
    const payload = { type: "update" };
    const service = {
      socialModuleChatLifecycleAssertThreadBelongsToChat: jest
        .fn()
        .mockResolvedValue(undefined),
      modules: {
        social: {
          threadsToMessages: {
            find: jest.fn(),
          },
          chatsToThreads: {
            find: jest.fn(),
          },
        },
      },
    };
    const handler = new Handler(service as any);
    const context = {
      req: {
        param: jest.fn((name: string) => {
          return {
            id: "subject-1",
            socialModuleProfileId: "profile-1",
            socialModuleChatId: "chat-1",
          }[name];
        }),
        query: jest.fn(() => undefined),
        parseBody: jest.fn().mockResolvedValue({
          data: JSON.stringify({
            socialModuleThreadId: "thread-body",
            payload,
          }),
        }),
      },
      json: jest.fn((payload: unknown) => payload),
    };

    await handler.execute(context as any, jest.fn());

    expect(
      service.socialModuleChatLifecycleAssertThreadBelongsToChat,
    ).toHaveBeenCalledWith({
      socialModuleChatId: "chat-1",
      socialModuleThreadId: "thread-body",
    });
    expect(
      service.modules.social.threadsToMessages.find,
    ).not.toHaveBeenCalled();
    expect(mockSocialModuleActionCreate).toHaveBeenCalledWith({
      data: {
        payload,
      },
      options: {
        headers: {
          "X-RBAC-SECRET-KEY": "test-rbac-secret-key",
        },
      },
    });
    expect(mockSocialModuleThreadsToActionsCreate).toHaveBeenCalledWith({
      data: {
        actionId: "action-1",
        threadId: "thread-body",
      },
      options: {
        headers: {
          "X-RBAC-SECRET-KEY": "test-rbac-secret-key",
        },
      },
    });
  });

  /**
   * BDD Scenario: action create resolves thread from payload message.
   *
   * Given: message update/delete logging does not pass socialModuleThreadId in the query.
   * When: the action payload contains the affected message id.
   * Then: the action is linked to the same thread as that message.
   */
  it("When: creating action for message payload Then: resolves message thread", async () => {
    const service = {
      socialModuleChatLifecycleAssertThreadBelongsToChat: jest
        .fn()
        .mockResolvedValue(undefined),
      modules: {
        social: {
          threadsToMessages: {
            find: jest.fn().mockResolvedValue([
              {
                id: "thread-message-1",
                threadId: "thread-1",
                messageId: "message-1",
                createdAt: "2026-01-01T00:00:00.000Z",
              },
            ]),
          },
          chatsToThreads: {
            find: jest.fn().mockResolvedValue([
              {
                id: "chat-thread-1",
                chatId: "chat-1",
                threadId: "thread-1",
              },
            ]),
          },
        },
      },
    };
    const handler = new Handler(service as any);
    const context = {
      req: {
        param: jest.fn((name: string) => {
          return {
            id: "subject-1",
            socialModuleProfileId: "profile-1",
            socialModuleChatId: "chat-1",
          }[name];
        }),
        query: jest.fn(() => undefined),
        parseBody: jest.fn().mockResolvedValue({
          data: JSON.stringify({
            payload: {
              type: "delete",
              message: {
                id: "message-1",
              },
            },
          }),
        }),
      },
      json: jest.fn((payload: unknown) => payload),
    };

    await handler.execute(context as any, jest.fn());

    expect(
      service.socialModuleChatLifecycleAssertThreadBelongsToChat,
    ).not.toHaveBeenCalled();
    expect(service.modules.social.threadsToMessages.find).toHaveBeenCalledWith({
      params: {
        filters: {
          and: [
            {
              column: "messageId",
              method: "eq",
              value: "message-1",
            },
          ],
        },
      },
    });
    expect(service.modules.social.chatsToThreads.find).toHaveBeenCalledWith({
      params: {
        filters: {
          and: [
            {
              column: "chatId",
              method: "eq",
              value: "chat-1",
            },
          ],
        },
      },
    });
    expect(mockSocialModuleThreadsToActionsCreate).toHaveBeenCalledWith({
      data: {
        actionId: "action-1",
        threadId: "thread-1",
      },
      options: {
        headers: {
          "X-RBAC-SECRET-KEY": "test-rbac-secret-key",
        },
      },
    });
  });
});
