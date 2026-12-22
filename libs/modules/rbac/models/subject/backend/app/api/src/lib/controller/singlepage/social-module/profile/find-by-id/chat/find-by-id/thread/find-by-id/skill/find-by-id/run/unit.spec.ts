const mockKnowledgeLearnContent = jest.fn();
const mockLlmComplete = jest.fn();
const mockSocialModuleMessageCreate = jest.fn();
const mockSocialModuleProfilesToMessagesCreate = jest.fn();
const mockSocialModuleChatsToMessagesCreate = jest.fn();
const mockSocialModuleThreadsToMessagesCreate = jest.fn();

jest.mock("@sps/shared-utils", () => {
  return {
    ...jest.requireActual("@sps/shared-utils"),
    RBAC_SECRET_KEY: "rbac-secret",
  };
});

jest.mock("@sps/backend-utils", () => {
  return {
    getHttpErrorType: (error: Error) => ({
      status: 400,
      message: error.message,
      details: null,
    }),
  };
});

jest.mock("@sps/knowledge/backend/app/api/src/lib/configuration", () => {
  return {
    getKnowledgeConfiguration: () => ({
      llm: {
        url: "http://llm.test",
      },
    }),
  };
});

jest.mock("@sps/knowledge/backend/app/api/src/lib/service", () => {
  return {
    Service: jest.fn().mockImplementation(() => {
      return {
        learnContent: (...args: unknown[]) =>
          mockKnowledgeLearnContent(...args),
      };
    }),
  };
});

jest.mock("@sps/knowledge/backend/app/api/src/lib/generation", () => {
  return {
    LlmChatClient: jest.fn().mockImplementation(() => {
      return {
        complete: (...args: unknown[]) => mockLlmComplete(...args),
      };
    }),
  };
});

jest.mock("@sps/social/models/message/sdk/server", () => {
  return {
    api: {
      create: (...args: unknown[]) => mockSocialModuleMessageCreate(...args),
    },
  };
});

jest.mock("@sps/social/relations/profiles-to-messages/sdk/server", () => {
  return {
    api: {
      create: (...args: unknown[]) =>
        mockSocialModuleProfilesToMessagesCreate(...args),
    },
  };
});

jest.mock("@sps/social/relations/chats-to-messages/sdk/server", () => {
  return {
    api: {
      create: (...args: unknown[]) =>
        mockSocialModuleChatsToMessagesCreate(...args),
    },
  };
});

jest.mock("@sps/social/relations/threads-to-messages/sdk/server", () => {
  return {
    api: {
      create: (...args: unknown[]) =>
        mockSocialModuleThreadsToMessagesCreate(...args),
    },
  };
});

import { Handler } from "./index";

function createContext(body: Record<string, unknown> = {}) {
  return {
    req: {
      param: (name: string) => {
        return {
          id: "subject-1",
          socialModuleProfileId: "profile-1",
          socialModuleChatId: "chat-1",
          socialModuleThreadId: "thread-1",
          socialModuleSkillId: "skill-1",
        }[name];
      },
      json: jest.fn().mockResolvedValue({
        transcript: "Video transcript",
        ...body,
      }),
    },
    json: jest.fn((payload: unknown) => payload),
  } as any;
}

function createService(
  overrides: {
    profilesToSkills?: unknown[];
  } = {},
) {
  return {
    repository: {
      withChatSettingsLock: (_id: string, operation: () => Promise<unknown>) =>
        operation(),
    },
    protectedContent: { grants: jest.fn().mockResolvedValue({ links: [] }) },
    customerWork: { assertChatAccess: jest.fn() },
    socialModuleChatLifecycleAssertThreadBelongsToChat: jest.fn(),
    modules: {
      social: {
        message: { create: mockSocialModuleMessageCreate },
        profilesToMessages: {
          create: mockSocialModuleProfilesToMessagesCreate,
        },
        chatsToMessages: { create: mockSocialModuleChatsToMessagesCreate },
        threadsToMessages: { create: mockSocialModuleThreadsToMessagesCreate },
        chat: { findById: jest.fn().mockResolvedValue({ variant: "ai-chat" }) },
        profilesToChats: {
          find: jest.fn().mockResolvedValue([
            {
              profileId: "profile-1",
              chatId: "chat-1",
            },
          ]),
        },
        profilesToSkills: {
          find: jest.fn().mockResolvedValue(
            overrides.profilesToSkills ?? [
              {
                profileId: "profile-1",
                skillId: "skill-1",
              },
            ],
          ),
        },
        skillsToKnowledgeModuleSources: {
          findOrCreate: jest.fn().mockResolvedValue({}),
        },
        messagesToKnowledgeModuleSources: {
          findOrCreate: jest.fn().mockResolvedValue({}),
        },
        profilesToKnowledgeModuleSources: {
          findWithScopes: jest.fn().mockResolvedValue([]),
          create: jest.fn().mockResolvedValue({
            id: "profile-document-relation-1",
          }),
        },
        profile: {
          findById: jest.fn().mockResolvedValue({
            id: "profile-1",
            slug: "signlepagestartup",
            adminTitle: "signlepagestartup",
            description: {
              en: "Commercial real estate profile",
            },
          }),
        },
        skill: {
          findById: jest.fn().mockResolvedValue({
            id: "skill-1",
            slug: "youtube-description",
            title: "YouTube Description",
            description: "Return a YouTube description.",
          }),
        },
      },
    },
    socialModuleChatLifecycleIsSubjectAdmin: jest.fn().mockResolvedValue(false),
  } as any;
}

describe("Given: rbac social skill transcript run", () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockKnowledgeLearnContent.mockImplementation(async ({ onSourceSaved }) => {
      await onSourceSaved("knowledge-document-1");
      return {
        source: {
          id: "knowledge-document-1",
        },
        index: {
          createdChunks: 2,
        },
      };
    });
    mockLlmComplete.mockResolvedValue({
      answer: "Generated description",
      model: "openai/gpt-5-5",
      provider: "openai",
      providerModel: "gpt-5.5",
      usage: {
        totalTokens: 42,
      },
    });
    mockSocialModuleMessageCreate
      .mockResolvedValueOnce({
        id: "user-message-1",
        description: "Skill run",
      })
      .mockResolvedValueOnce({
        id: "assistant-message-1",
        description: "Generated description",
      });
    mockSocialModuleProfilesToMessagesCreate.mockResolvedValue({});
    mockSocialModuleChatsToMessagesCreate.mockResolvedValue({});
    mockSocialModuleThreadsToMessagesCreate.mockResolvedValue({});
  });

  /**
   * BDD Scenario
   * Given: the selected skill is linked to the profile.
   * When: the skill run endpoint receives a transcript.
   * Then: Knowledge stores generic transcript content and RBAC links the document to the profile.
   */
  it("When: profile skill is run Then: transcript is learned and generation is saved as assistant message", async () => {
    const service = createService();
    const handler = new Handler(service);
    const context = createContext({
      title: "Video title",
    });

    await handler.execute(context, jest.fn());

    expect(mockKnowledgeLearnContent).toHaveBeenCalledWith(
      expect.objectContaining({
        slug: expect.stringMatching(/^knowledge-profile-1-thread-1-skill-1-/),
        title: "Video title",
        content: "Video transcript",
      }),
    );
    expect(
      service.modules.social.profilesToKnowledgeModuleSources.create,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          profileId: "profile-1",
          knowledgeModuleSourceId: "knowledge-document-1",
        },
      }),
    );
    expect(mockLlmComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "openai/gpt-5-5",
        messages: expect.arrayContaining([
          expect.objectContaining({
            role: "system",
            content: expect.stringContaining("Return a YouTube description."),
          }),
          expect.objectContaining({
            role: "user",
            content: expect.stringContaining("Video transcript"),
          }),
        ]),
      }),
    );
    expect(mockSocialModuleMessageCreate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          description: "Generated description",
          metadata: expect.objectContaining({
            socialSkillRun: expect.objectContaining({
              role: "assistant",
              modelSlug: "openai/gpt-5-5",
            }),
          }),
        }),
      }),
    );
    expect(context.json).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          knowledgeSource: {
            id: "knowledge-document-1",
          },
        }),
      }),
    );
  });

  /**
   * BDD Scenario
   * Given: the social profile description was stored as TipTap JSON.
   * When: the profile skill run prompt is built.
   * Then: the LLM receives plain profile description text instead of editor JSON.
   */
  it("When: profile description is legacy TipTap JSON Then: skill prompt uses plain text", async () => {
    const service = createService();

    service.modules.social.profile.findById.mockResolvedValue({
      id: "profile-1",
      slug: "signlepagestartup",
      adminTitle: "signlepagestartup",
      description: {
        en: JSON.stringify({
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [
                {
                  type: "text",
                  text: "Uses profile knowledge as business context.",
                },
              ],
            },
          ],
        }),
      },
    });

    const handler = new Handler(service);

    await handler.execute(createContext(), jest.fn());

    const userMessage = mockLlmComplete.mock.calls[0][0].messages.find(
      (message: { role: string }) => message.role === "user",
    );

    expect(userMessage.content).toContain(
      "Uses profile knowledge as business context.",
    );
    expect(userMessage.content).not.toContain('"type":"doc"');
  });

  it("rejects a linked skill outside the selected profile's chat before learning the transcript", async () => {
    const service = createService();
    service.modules.social.profilesToChats.find.mockResolvedValue([]);

    await expect(
      new Handler(service).execute(createContext(), jest.fn()),
    ).rejects.toThrow(
      "Requested social-module chat does not belong to profile",
    );
    expect(mockKnowledgeLearnContent).not.toHaveBeenCalled();
    expect(mockLlmComplete).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario
   * Given: the selected skill is not linked to the profile.
   * When: the subject tries to run that skill.
   * Then: the endpoint rejects the request before Knowledge or LLM calls.
   */
  it.each(["member", "admin"])(
    "rejects a skill not linked to the profile even when the %s has chat access",
    async (actor) => {
      const service = createService({ profilesToSkills: [] });
      if (actor === "admin") {
        service.modules.social.profilesToChats.find.mockResolvedValue([]);
        service.socialModuleChatLifecycleIsSubjectAdmin.mockResolvedValue(true);
      }
      const handler = new Handler(service);

      await expect(handler.execute(createContext(), jest.fn())).rejects.toThrow(
        "Requested social skill is not linked to profile",
      );
      expect(mockKnowledgeLearnContent).not.toHaveBeenCalled();
      expect(mockLlmComplete).not.toHaveBeenCalled();
    },
  );
});
