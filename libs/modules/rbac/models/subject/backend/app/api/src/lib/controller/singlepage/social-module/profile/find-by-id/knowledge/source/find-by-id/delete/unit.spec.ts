const deleteSource = jest.fn();

jest.mock("@sps/knowledge/backend/app/api/src/lib/service", () => {
  return {
    Service: jest.fn().mockImplementation(() => {
      return {
        deleteSource,
      };
    }),
  };
});

import { Handler } from "./index";

function createContext() {
  return {
    req: {
      param: jest.fn((name: string) => {
        const params: Record<string, string> = {
          id: "subject-1",
          socialModuleProfileId: "profile-1",
          knowledgeModuleSourceId: "source-1",
        };

        return params[name];
      }),
      query: jest.fn((name: string) => {
        const params: Record<string, string> = {
          targetSocialModuleProfileId: "assistant-profile-1",
          socialModuleChatId: "chat-1",
        };

        return params[name];
      }),
    },
    json: jest.fn((body: unknown) => {
      return new Response(JSON.stringify(body));
    }),
  };
}

describe("rbac profile-scoped Knowledge Source deletion", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    deleteSource.mockResolvedValue({
      id: "source-1",
      title: "Deleted knowledge",
    });
  });

  /**
   * BDD Scenario: scoped target profile deletion.
   *
   * Given: a requester profile and target AI profile are connected to the same chat.
   * When: the source is linked to the target profile.
   * Then: Knowledge hard delete runs for the requested source id.
   */
  it("deletes a source linked to the target profile in the chat", async () => {
    const profilesToChatsFind = jest
      .fn()
      .mockResolvedValueOnce([{ id: "requester-chat-link" }])
      .mockResolvedValueOnce([{ id: "target-chat-link" }]);
    const profilesToKnowledgeModuleSourcesFind = jest.fn().mockResolvedValue([
      {
        id: "profile-source-link",
        profileId: "assistant-profile-1",
        variant: "default",
        knowledgeModuleSourceId: "source-1",
      },
    ]);
    const service = {
      chatAgentManagement: {
        execute: jest.fn().mockResolvedValue([{ id: "assistant-profile-1" }]),
      },
      module: {
        subjectsToSocialModuleProfiles: {
          find: jest.fn().mockResolvedValue([]),
        },
      },
      modules: {
        knowledge: {
          source: {
            findById: jest
              .fn()
              .mockResolvedValue({ id: "source-1", variant: "default" }),
          },
        },
        social: {
          chat: {
            findById: jest.fn().mockResolvedValue({ variant: "default" }),
          },
          profilesToChats: {
            find: profilesToChatsFind,
          },
          profilesToKnowledgeModuleSources: {
            findWithScopes: profilesToKnowledgeModuleSourcesFind,
          },
        },
      },
    } as any;
    const context = createContext() as any;

    await new Handler(service).execute(context, jest.fn());

    expect(deleteSource).toHaveBeenCalledWith("source-1");
    expect(context.json).toHaveBeenCalledWith({
      data: {
        id: "source-1",
        title: "Deleted knowledge",
      },
    });
  });

  /**
   * BDD Scenario: unlinked source deletion.
   *
   * Given: the target profile does not own the requested Knowledge Source.
   * When: a delete request is handled.
   * Then: Knowledge hard delete is not called.
   */
  it.each([
    { name: "unlinked", links: [] },
    {
      name: "linked to someone else",
      links: [{ profileId: "other", variant: "default" }],
    },
    {
      name: "hidden",
      links: [{ profileId: "assistant-profile-1", variant: "hidden" }],
    },
    {
      name: "shared with another profile",
      links: [
        { profileId: "assistant-profile-1", variant: "default" },
        { profileId: "other", variant: "default" },
      ],
    },
  ])("preserves a source that is $name", async ({ links }) => {
    const service = {
      chatAgentManagement: {
        execute: jest.fn().mockResolvedValue([{ id: "assistant-profile-1" }]),
      },
      module: {
        subjectsToSocialModuleProfiles: {
          find: jest.fn().mockResolvedValue([]),
        },
      },
      modules: {
        knowledge: {
          source: {
            findById: async () => ({ variant: "default", id: "source-1" }),
          },
        },
        social: {
          chat: {
            findById: jest.fn().mockResolvedValue({ variant: "default" }),
          },
          profilesToChats: {
            find: jest
              .fn()
              .mockResolvedValueOnce([{ id: "requester-chat-link" }])
              .mockResolvedValueOnce([{ id: "target-chat-link" }]),
          },
          profilesToKnowledgeModuleSources: {
            findWithScopes: jest.fn().mockResolvedValue(links),
          },
        },
      },
    } as any;

    await expect(
      new Handler(service).execute(createContext() as any, jest.fn()),
    ).rejects.toThrow(
      /Requested Knowledge Source is not linked to profile|Profile knowledge source is unavailable/,
    );
    expect(deleteSource).not.toHaveBeenCalled();
  });
});
