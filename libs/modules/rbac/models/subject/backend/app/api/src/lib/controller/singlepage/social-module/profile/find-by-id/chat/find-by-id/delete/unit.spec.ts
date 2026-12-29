const mockSocialModuleChatDelete = jest.fn();
const mockSocialModuleActionDelete = jest.fn();
const mockSocialModuleMessageDelete = jest.fn();
const mockSocialModuleThreadDelete = jest.fn();

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_JWT_SECRET: "jwt-secret",
  RBAC_SECRET_KEY: "rbac-secret",
}));

jest.mock("@sps/backend-utils", () => ({
  getHttpErrorType: (error: Error) => ({
    status: 400,
    message: error.message,
    details: null,
  }),
}));

jest.mock("@sps/social/models/action/sdk/server", () => ({
  api: {
    delete: (...args: unknown[]) => mockSocialModuleActionDelete(...args),
  },
}));

jest.mock("@sps/social/models/message/sdk/server", () => ({
  api: {
    delete: (...args: unknown[]) => mockSocialModuleMessageDelete(...args),
  },
}));

jest.mock("@sps/social/models/thread/sdk/server", () => ({
  api: {
    delete: (...args: unknown[]) => mockSocialModuleThreadDelete(...args),
  },
}));

import { Handler } from "./index";

function createContext() {
  return {
    req: {
      param: (name: string) => {
        return {
          id: "subject-1",
          socialModuleProfileId: "profile-1",
          socialModuleChatId: "chat-1",
        }[name];
      },
    },
    json: jest.fn((payload: unknown) => payload),
  } as any;
}

function createService(props: { isAdmin: boolean }) {
  return {
    socialChatSettings: { deleteChat: mockSocialModuleChatDelete },
    socialModuleChatLifecycleAssertSubjectOwnsChat: jest
      .fn()
      .mockResolvedValue(undefined),
    modules: {
      social: {
        profile: {
          findById: jest.fn(),
        },
        chat: {
          findById: jest.fn().mockResolvedValue({
            id: "chat-1",
            title: {
              en: "Lupapupa",
            },
          }),
        },
        profilesToChats: {
          find: jest.fn().mockResolvedValue([]),
        },
        chatsToThreads: {
          find: jest
            .fn()
            .mockResolvedValue([{ chatId: "chat-1", threadId: "thread-1" }]),
        },
        chatsToMessages: {
          find: jest
            .fn()
            .mockResolvedValue([{ chatId: "chat-1", messageId: "message-1" }]),
        },
        chatsToActions: {
          find: jest
            .fn()
            .mockResolvedValue([{ chatId: "chat-1", actionId: "action-1" }]),
        },
      },
    },
    socialModuleChatLifecycleIsSubjectAdmin: jest
      .fn()
      .mockResolvedValue(props.isAdmin),
  } as any;
}

describe("Given: RBAC social chat deletion", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSocialModuleChatDelete.mockResolvedValue({
      id: "chat-1",
    });
  });

  it.each([true, false])(
    "refuses deletion from a profile outside the chat (project admin %s)",
    async (isAdmin) => {
      const service = createService({ isAdmin });
      const handler = new Handler(service);

      await expect(handler.execute(createContext(), jest.fn())).rejects.toThrow(
        "Not found error. Requested social-module chat not found",
      );
      expect(mockSocialModuleChatDelete).not.toHaveBeenCalled();
    },
  );
});
