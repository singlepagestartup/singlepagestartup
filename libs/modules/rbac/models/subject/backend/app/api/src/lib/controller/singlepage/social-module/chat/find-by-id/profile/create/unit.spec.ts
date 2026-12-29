const mockSocialModuleProfileCreate = jest.fn();
const mockSocialModuleProfilesToChatsCreate = jest.fn();
const mockSubjectsToSocialModuleProfilesCreate = jest.fn();
const mockCreateId = jest.fn();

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

jest.mock("@sps/shared-configuration", () => ({
  internationalization: {
    defaultLanguage: {
      code: "en",
    },
  },
}));

jest.mock("@paralleldrive/cuid2", () => ({
  createId: () => mockCreateId(),
}));

import { Handler } from "./index";

function createContext(data: Record<string, unknown>, chatId = "chat-1") {
  return {
    get: jest.fn(),
    req: {
      param: (name: string) => {
        return {
          id: "subject-1",
          socialModuleChatId: chatId,
        }[name];
      },
      parseBody: jest.fn().mockResolvedValue({
        data: JSON.stringify(data),
      }),
    },
    json: jest.fn((payload: unknown) => payload),
  } as any;
}

function createService(props: { agentVariant?: string } = {}) {
  return {
    chatAgentInvitations: {
      execute: jest.fn().mockResolvedValue(new Set(["agent-subject-1"])),
    },
    repository: {
      withChatSettingsLock: (_id: string, task: () => Promise<unknown>) =>
        task(),
    },
    chatHistoryRead: {
      chatPlacementTime: async () => new Date("2026-03-01T10:00:00Z"),
    },
    protectedContent: {
      personalRoleId: jest.fn().mockResolvedValue("personal-role"),
      setRole: jest.fn(),
      issueRecordPermissions: jest.fn(),
    },
    chatOwnership: { assertOwner: jest.fn() },
    socialModuleChatLifecycleAssertSubjectOwnsChat: jest
      .fn()
      .mockResolvedValue(undefined),
    findById: jest.fn().mockResolvedValue({
      id: "agent-subject-1",
      slug: "maxim-ivanov",
      variant: props.agentVariant || "agent",
    }),
    modules: {
      social: {
        chat: { findById: jest.fn().mockResolvedValue({ variant: "ai-chat" }) },
        chatsToThreads: { find: jest.fn().mockResolvedValue([]) },
        chatsToMessages: { find: jest.fn().mockResolvedValue([]) },
        threadsToCrmModuleTasks: {
          channelBindings: jest.fn().mockResolvedValue([]),
        },
        profile: {
          create: mockSocialModuleProfileCreate,
          findById: jest.fn(),
          find: jest.fn().mockResolvedValue([]),
        },
        profilesToChats: {
          create: mockSocialModuleProfilesToChatsCreate,
          find: jest.fn().mockResolvedValue([]),
        },
      },
    },
    module: {
      subjectsToSocialModuleProfiles: {
        create: mockSubjectsToSocialModuleProfilesCreate,
        find: jest.fn().mockResolvedValue([]),
      },
    },
  } as any;
}

describe("Given: Chat-local agent profile creation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCreateId.mockReturnValue("generated-profile-id");
    mockSocialModuleProfileCreate.mockResolvedValue({
      id: "social-profile-1",
      slug: "maxim-ivanov-generated",
      variant: "artificial-intelligence",
    });
    mockSubjectsToSocialModuleProfilesCreate.mockResolvedValue({
      id: "subject-profile-1",
    });
    mockSocialModuleProfilesToChatsCreate.mockResolvedValue({
      id: "profile-chat-1",
      profileId: "social-profile-1",
      chatId: "chat-1",
    });
  });

  it.each(["all", "future"] as const)(
    "grants only the selected %s history to the resolved profile owner",
    async (history) => {
      const service = createService();
      service.modules.social.chat.findById.mockResolvedValue({
        variant: "default",
      });
      service.modules.social.profile.findById.mockResolvedValue({
        id: "social-profile-1",
        variant: "default",
      });
      service.module.subjectsToSocialModuleProfiles.find.mockResolvedValue([
        { subjectId: "owner", variant: "default" },
        { subjectId: "assistant-owner", variant: "assistant" },
      ]);
      const handler = new Handler(service);
      const data = { socialModuleProfileId: "social-profile-1", history };
      await handler.execute(createContext(data), jest.fn());
      expect(mockSocialModuleProfilesToChatsCreate).toHaveBeenCalledWith({
        data: {
          chatId: "chat-1",
          profileId: "social-profile-1",
          variant: "invited",
          createdAt: new Date("2026-03-01T10:00:00Z"),
        },
      });
      const access = service.protectedContent;
      if (history === "all") {
        expect(access.personalRoleId).toHaveBeenCalledWith("owner");
        expect(access.setRole).toHaveBeenCalledWith(
          "/api/social/profiles-to-chats/profile-chat-1",
          ["GET"],
          "personal-role",
          true,
        );
      } else {
        expect(access.setRole).not.toHaveBeenCalled();
      }
      service.modules.social.profilesToChats.find.mockResolvedValue([
        { id: "profile-chat-1" },
      ]);
      await handler.execute(
        createContext({ ...data, history: "all" }),
        jest.fn(),
      );
      expect(access.setRole).toHaveBeenCalledTimes(history === "all" ? 1 : 0);
      expect(mockSocialModuleProfilesToChatsCreate).toHaveBeenCalledTimes(1);
    },
  );

  it("rejects malformed history before inviting a participant", async () => {
    await expect(
      new Handler(createService()).execute(
        createContext({ socialModuleProfileId: "profile", history: true }),
        jest.fn(),
      ),
    ).rejects.toThrow("Choose all messages");
    expect(mockSocialModuleProfilesToChatsCreate).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario
   * Given: the target RBAC subject has variant agent.
   * When: it is added to a chat through agentSubjectId.
   * Then: a new empty AI social profile is created and linked to the chat.
   */
  it("When: adding agentSubjectId Then: creates an empty AI profile for that chat", async () => {
    const service = createService();
    const handler = new Handler(service);

    const response = await handler.execute(
      createContext({ agentSubjectId: "agent-subject-1" }),
      jest.fn(),
    );

    expect(
      service.socialModuleChatLifecycleAssertSubjectOwnsChat,
    ).toHaveBeenCalledWith({
      subjectId: "subject-1",
      socialModuleChatId: "chat-1",
    });
    expect(mockSocialModuleProfileCreate).toHaveBeenCalledWith({
      data: {
        variant: "artificial-intelligence",
        className: "",
        adminTitle: "maxim-ivanov",
        slug: "maxim-ivanov-generate",
        title: {
          en: "maxim-ivanov",
        },
        subtitle: {},
        description: {},
      },
    });
    expect(mockSubjectsToSocialModuleProfilesCreate).toHaveBeenCalledWith({
      data: {
        subjectId: "agent-subject-1",
        socialModuleProfileId: "social-profile-1",
      },
    });
    expect(mockSubjectsToSocialModuleProfilesCreate).toHaveBeenCalledWith({
      data: {
        subjectId: "subject-1",
        variant: "assistant",
        socialModuleProfileId: "social-profile-1",
      },
    });
    expect(mockSocialModuleProfilesToChatsCreate).toHaveBeenCalledWith({
      data: {
        profileId: "social-profile-1",
        chatId: "chat-1",
      },
    });
    expect(response).toEqual({
      data: {
        id: "profile-chat-1",
        profileId: "social-profile-1",
        chatId: "chat-1",
      },
    });
  });

  /**
   * BDD Scenario
   * Given: the same agent subject is added to different chats.
   * When: there is no existing profile-to-chat relation in each chat.
   * Then: a fresh AI profile is created for each chat instead of sharing one profile.
   */
  it("When: adding the same agent to different chats Then: creates separate profiles", async () => {
    const handler = new Handler(createService());

    await handler.execute(
      createContext({ agentSubjectId: "agent-subject-1" }, "chat-1"),
      jest.fn(),
    );
    await handler.execute(
      createContext({ agentSubjectId: "agent-subject-1" }, "chat-2"),
      jest.fn(),
    );

    expect(mockSocialModuleProfileCreate).toHaveBeenCalledTimes(2);
    expect(mockSocialModuleProfilesToChatsCreate).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        data: expect.objectContaining({
          chatId: "chat-2",
        }),
      }),
    );
  });

  /**
   * BDD Scenario
   * Given: a non-agent RBAC subject id is submitted as agentSubjectId.
   * When: the handler validates the target subject.
   * Then: profile creation is rejected before any social.profile mutation.
   */
  it("When: adding non-agent subject Then: rejects profile creation", async () => {
    const handler = new Handler(createService({ agentVariant: "default" }));

    await expect(
      handler.execute(
        createContext({ agentSubjectId: "agent-subject-1" }),
        jest.fn(),
      ),
    ).rejects.toThrow('Requested subject must have variant="agent"');

    expect(mockSocialModuleProfileCreate).not.toHaveBeenCalled();
    expect(mockSubjectsToSocialModuleProfilesCreate).not.toHaveBeenCalled();
    expect(mockSocialModuleProfilesToChatsCreate).not.toHaveBeenCalled();
  });
});
