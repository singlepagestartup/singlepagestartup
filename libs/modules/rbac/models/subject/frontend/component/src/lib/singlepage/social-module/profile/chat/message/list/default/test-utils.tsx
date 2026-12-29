import { render } from "@testing-library/react";
import Component from "./client";
import type { IChatDialog, IOrderThreadOpen } from "./interface";
import type { OpenRouterReasoningValue } from "./types";

export const mockMessageCreateMutate = jest.fn();
export const mockMessageDeleteMutate = jest.fn();
export const mockMessageUpdateMutate = jest.fn();
export const mockOpenRouterModelFavoriteUpdateMutate = jest.fn();
export const mockThreadUpdateMutate = jest.fn();
export const mockProfileSkillFind = jest.fn();
export const mockProfileUpdateMutate = jest.fn();
export const mockProfileAvatarUpdateMutateAsync = jest.fn();
export const mockProfileUpdateMutateAsync = jest.fn();
export const mockKnowledgeSourceUpdateMutate = jest.fn();
export const mockKnowledgeSourceCreateMutate = jest.fn();
export const mockCreateKnowledgeWithFiles = jest.fn();
export const mockAttachKnowledgeFiles = jest.fn();
export const mockKnowledgeReindexDocumentMutateAsync = jest.fn();
export const mockKnowledgeSourceDeleteMutateAsync = jest.fn();
export const mockKnowledgeSourceFindRefetch = jest.fn();
export const mockSocialSkillCreateMutateAsync = jest.fn();
export const mockSocialSkillUpdateMutateAsync = jest.fn();
export const mockProfilesToSkillsCreateMutateAsync = jest.fn();
export const mockToastError = jest.fn();
export const mockToastSuccess = jest.fn();
export const mockCustomerWork = jest.fn();
export const mockChangeCustomerWork = jest.fn();
export const mockChangeAgentServices = jest.fn();
export const mockOrderWorkRead = jest.fn();
export const mockOrderWorkContent = jest.fn();

jest.mock("client-only", () => ({}), { virtual: true });
export const mockChatComponentState = {
  favoriteModelIds: [] as string[],
  knowledgeSources: [] as any[],
  fixedStageModelId: undefined as string | undefined,
  fixedStageModelReasoning: undefined as OpenRouterReasoningValue | undefined,
  orderModelIds: ["openai/gpt-5.2"] as string[],
  profileMessageRelations: [] as any[],
  profiles: [] as any[],
  profileSkillRelations: [] as any[],
  socialModuleActions: [] as any[],
  socialModuleMessages: [] as any[],
  socialSkills: [] as any[],
};

jest.mock("@sps/social/models/skill/frontend/component", () => {
  const views: Record<string, React.ComponentType<any>> = {
    "chat-mention-option": jest.requireActual(
      "@sps/social/models/skill/frontend/component/src/lib/singlepage/chat-mention-option/Component",
    ).Component,
    "chat-selected-pill": jest.requireActual(
      "@sps/social/models/skill/frontend/component/src/lib/singlepage/chat-selected-pill/Component",
    ).Component,
    "chat-create-dialog": jest.requireActual(
      "@sps/social/models/skill/frontend/component/src/lib/singlepage/chat-create-dialog/Component",
    ).Component,
  };
  return {
    Component: (props: any) => {
      const View = views[props.variant];
      return View ? <View {...props} /> : null;
    },
  };
});
jest.mock("@sps/ecommerce/models/product/frontend/component", () => ({
  Component: () => null,
}));

jest.mock("@sps/social/models/action/frontend/component", () => ({
  Component: jest.requireActual(
    "@sps/social/models/action/frontend/component/src/lib/singlepage/chat-action-row/Component",
  ).Component,
}));

jest.mock("@sps/file-storage/models/file/frontend/component", () => ({
  Component: () => null,
}));

jest.mock(
  "@sps/social/relations/profiles-to-messages/frontend/component",
  () => {
    return {
      Component: ({ children }: { children?: (props: any) => any }) => {
        return typeof children === "function"
          ? children({ data: mockChatComponentState.profileMessageRelations })
          : null;
      },
    };
  },
);

jest.mock(
  "@sps/social/relations/profiles-to-actions/frontend/component",
  () => {
    return {
      Component: ({ children }: { children?: (props: any) => any }) => {
        return typeof children === "function" ? children({ data: [] }) : null;
      },
    };
  },
);

jest.mock("sonner", () => {
  return {
    toast: {
      error: (...args: unknown[]) => mockToastError(...args),
      success: (...args: unknown[]) => mockToastSuccess(...args),
    },
  };
});

jest.mock("@sps/social/models/profile/frontend/component", () => {
  return {
    getLocalizedPlainText: (
      title: Record<string, string> | undefined,
      language: string,
    ) => title?.[language],
    Component: (props: any) => {
      if (props.variant === "find") {
        const idFilter = props.apiProps?.params?.filters?.and?.find(
          (filter: any) => filter.column === "id",
        );
        const profiles = idFilter
          ? mockChatComponentState.profiles.filter((profile) => {
              return profile.id === idFilter.value;
            })
          : mockChatComponentState.profiles;

        return typeof props.children === "function"
          ? props.children({ data: profiles })
          : null;
      }

      if (props.variant === "id-settings") {
        const { Component: ProfileSettings } = jest.requireActual(
          "@sps/social/models/profile/frontend/component/src/lib/singlepage/id-settings/ClientComponent",
        );
        return <ProfileSettings {...props} />;
      }
      if (props.variant === "chat-message-row") {
        return (
          <article>
            <button
              type="button"
              onClick={(event) => {
                props.onProfileOpen?.(
                  props.profile ?? props.data,
                  event.currentTarget,
                  props.avatar,
                  props.data.title?.[props.language],
                );
              }}
            >
              {props.profile?.slug ?? props.data.slug}
            </button>
            {props.attachmentsSlot}
            <p>{props.message.description}</p>
            {props.messageContentSlot}
            {props.interactionSlot}
          </article>
        );
      }

      if (props.variant === "chat-profile-sidebar") {
        return (
          <aside data-profile-id={props.data.id}>
            <h2>
              {props.displayName || props.data.adminTitle || props.data.slug}
            </h2>
            {props.onClose && (
              <button type="button" onClick={props.onClose}>
                Close profile sidebar
              </button>
            )}
            {props.onProfileEdit ? (
              <button
                type="button"
                aria-label={`Edit profile ${props.data.slug}`}
                onClick={() => {
                  props.onProfileEdit?.(props.data);
                }}
              >
                Edit profile
              </button>
            ) : null}
            {props.onMcpServersEdit && (
              <button
                type="button"
                onClick={() => props.onMcpServersEdit(props.data)}
              >
                Edit MCP servers for {props.data.slug}
              </button>
            )}
            <section>
              <h3>Skills</h3>
              {props.onSkillCreate ? (
                <button
                  type="button"
                  onClick={() => {
                    props.onSkillCreate?.(props.data);
                  }}
                >
                  New skill for {props.data.slug}
                </button>
              ) : null}
              {props.skills?.map((skill: any) => {
                return (
                  <button
                    key={skill.id}
                    type="button"
                    onClick={() => {
                      props.onSkillEdit?.(skill);
                    }}
                  >
                    {skill.title || skill.slug}
                  </button>
                );
              })}
            </section>
            <section>
              <h3>Knowledge</h3>
              {props.onKnowledgeSourceCreate ? (
                <button
                  type="button"
                  onClick={() => {
                    props.onKnowledgeSourceCreate?.(props.data);
                  }}
                >
                  New knowledge for {props.data.slug}
                </button>
              ) : null}
              {props.knowledgeSources?.map((document: any) => {
                return (
                  <button
                    key={document.id}
                    type="button"
                    onClick={() => {
                      props.onKnowledgeSourceSelect?.(document);
                    }}
                  >
                    {document.title}
                  </button>
                );
              })}
            </section>
          </aside>
        );
      }

      return typeof props.children === "function"
        ? props.children({ data: [] })
        : null;
    },
  };
});

jest.mock("@sps/knowledge/models/source/frontend/component", () => {
  return {
    Component: (props: any) => {
      return (
        <div data-testid="knowledge-document-dialog-form">
          {props.attachments}
          <input
            aria-label="Knowledge title"
            value={props.draft?.title || ""}
            onChange={(event) => {
              props.onDraftChange?.({
                ...props.draft,
                title: event.target.value,
              });
            }}
          />
          <textarea
            aria-label="Knowledge content"
            value={props.draft?.content || ""}
            onChange={(event) => {
              props.onDraftChange?.({
                ...props.draft,
                content: event.target.value,
              });
            }}
          />
          <button
            type="button"
            disabled={props.saveBlocked}
            onClick={() => {
              props.onSave?.(props.data);
            }}
          >
            {props.mode === "create" ? "Create knowledge" : "Save knowledge"}
          </button>
          {props.mode !== "create" && props.onReindex ? (
            <button
              type="button"
              onClick={() => {
                void props.onReindex?.(props.data);
              }}
            >
              Reindex knowledge
            </button>
          ) : null}
          {props.mode !== "create" && props.onDelete ? (
            <>
              <button type="button" aria-label="Delete knowledge">
                Delete
              </button>
              <button
                type="button"
                onClick={() => {
                  void props.onDelete?.(props.data);
                }}
              >
                Delete Knowledge
              </button>
            </>
          ) : null}
        </div>
      );
    },
  };
});

jest.mock("@sps/social/models/skill/sdk/client", () => {
  return {
    api: {
      create: jest.fn(() => {
        return {
          mutateAsync: mockSocialSkillCreateMutateAsync,
          isPending: false,
        };
      }),
      update: jest.fn(() => {
        return {
          mutateAsync: mockSocialSkillUpdateMutateAsync,
          isPending: false,
        };
      }),
      find: jest.fn((request) => {
        const idFilter = request?.params?.filters?.and?.find((filter: any) => {
          return filter.column === "id";
        });
        const ids = Array.isArray(idFilter?.value) ? idFilter.value : null;

        return {
          data: ids
            ? mockChatComponentState.socialSkills.filter((skill) => {
                return ids.includes(skill.id);
              })
            : mockChatComponentState.socialSkills,
          isLoading: false,
        };
      }),
    },
    queryClient: {
      invalidateQueries: jest.fn(),
    },
  };
});

jest.mock("@sps/social/relations/profiles-to-skills/sdk/client", () => {
  return {
    api: {
      create: jest.fn(() => {
        return {
          mutateAsync: mockProfilesToSkillsCreateMutateAsync,
          isPending: false,
        };
      }),
      find: jest.fn((request) => {
        const profileFilter = request?.params?.filters?.and?.find(
          (filter: any) => {
            return filter.column === "profileId";
          },
        );
        const profileId = profileFilter?.value;

        return {
          data: profileId
            ? mockChatComponentState.profileSkillRelations.filter(
                (relation) => {
                  return relation.profileId === profileId;
                },
              )
            : mockChatComponentState.profileSkillRelations,
          isLoading: false,
        };
      }),
    },
    queryClient: {
      invalidateQueries: jest.fn(),
    },
  };
});

jest.mock("@sps/rbac/models/subject/sdk/client", () => {
  function getTargetProfileSkills(request: any) {
    const targetProfileId = request?.targetSocialModuleProfileId;

    if (!targetProfileId) {
      return mockChatComponentState.socialSkills;
    }

    const relationSkillIds = mockChatComponentState.profileSkillRelations
      .filter((relation) => {
        return relation.profileId === targetProfileId;
      })
      .map((relation) => {
        return relation.skillId;
      });

    if (relationSkillIds.length === 0) {
      return mockChatComponentState.socialSkills;
    }

    return mockChatComponentState.socialSkills.filter((skill) => {
      return relationSkillIds.includes(skill.id);
    });
  }

  return {
    privateMediaPath: jest.requireActual(
      "@sps/rbac/models/subject/sdk/client/src/lib/singlepage/private-media",
    ).privateMediaPath,
    api: {
      customerWorkForThread: (...args: unknown[]) => mockCustomerWork(...args),
      orderWork: {
        read: (...args: unknown[]) => mockOrderWorkRead(...args),
        content: (...args: unknown[]) => mockOrderWorkContent(...args),
        decision: jest.fn(() => ({})),
      },
      beginCustomerCheckout: () => ({ mutateAsync: mockChangeCustomerWork }),
      answerCustomerCheckout: () => ({ mutateAsync: mockChangeCustomerWork }),
      requestCustomerHandoff: () => ({ mutateAsync: mockChangeCustomerWork }),
      confirmCustomerCart: () => ({ mutateAsync: mockChangeCustomerWork }),
      rememberCustomerWork: () => ({ mutateAsync: mockChangeCustomerWork }),
      forgetCustomerWork: () => ({ mutateAsync: mockChangeCustomerWork }),
      updateCustomerWorkNote: () => ({ mutateAsync: mockChangeCustomerWork }),
      sendCustomerWorkMessage: () => ({ mutateAsync: mockChangeCustomerWork }),
      approveCustomerBudget: () => ({ mutateAsync: mockChangeCustomerWork }),
      storefrontDialog: () => ({
        mutateAsync: mockChangeAgentServices,
      }),
      storefrontDialogOrder: () => ({
        mutateAsync: mockChangeAgentServices,
      }),
      storefrontOrderRecommendation: () => ({
        mutateAsync: mockChangeAgentServices,
      }),
      socialModuleChatFindByIdThreadTyping: jest
        .fn()
        .mockResolvedValue({ active: true }),
      socialModuleChatFindByIdThreadMarkRead: () => ({
        mutateAsync: jest.fn().mockResolvedValue({}),
      }),
      socialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageFind: jest.fn(
        (request) => {
          const data = mockChatComponentState.socialModuleMessages;
          return {
            data: request.reactQueryOptions?.select?.(data) ?? data,
            isLoading: false,
          };
        },
      ),
      socialModuleProfileFindByIdChatFindByIdActionFind: jest.fn(() => {
        return {
          data: mockChatComponentState.socialModuleActions,
          isLoading: false,
        };
      }),
      socialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageCreate:
        jest.fn(() => {
          return {
            mutate: mockMessageCreateMutate,
            isPending: false,
            isSuccess: false,
          };
        }),
      socialModuleProfileFindByIdChatFindByIdMessageDelete: jest.fn(() => {
        return {
          mutate: mockMessageDeleteMutate,
          isPending: false,
          isSuccess: false,
        };
      }),
      socialModuleProfileFindByIdChatFindByIdMessageUpdate: jest.fn(() => {
        return {
          mutate: mockMessageUpdateMutate,
          isPending: false,
          isSuccess: false,
        };
      }),
      socialModuleProfileFindByIdChatFindByIdOpenrouterModelFind: jest.fn(
        ({ socialModuleThreadId }: { socialModuleThreadId?: string }) => {
          const models = [
            {
              id: "openai/gpt-5.2",
              canonicalId: "openai/gpt-5.2",
              name: "GPT-5.2",
              description: "Text model",
              contextLength: 128000,
              inputModalities: ["text"],
              outputModalities: ["text"],
              supportedParameters: ["reasoning"],
              supportsReasoning: true,
              reasoning: {
                defaultEffort: "high",
                defaultEnabled: true,
                mandatory: true,
                supportedEfforts: ["high", "low"],
                supportsMaxTokens: false,
              },
            },
            {
              id: "openai/gpt-basic",
              canonicalId: "openai/gpt-basic",
              name: "GPT Basic",
              description: "Text model without reasoning",
              contextLength: 32000,
              inputModalities: ["text"],
              outputModalities: ["text"],
              supportedParameters: [],
              supportsReasoning: false,
              reasoning: null,
            },
            {
              id: "gpt-5.2",
              canonicalId: "openai/gpt-5.2",
              name: "GPT-5.2",
              description: "OpenAI API",
              contextLength: 128000,
              inputModalities: ["text"],
              outputModalities: ["text"],
              supportedParameters: ["reasoning"],
              supportsReasoning: true,
              reasoning: {
                defaultEffort: "high",
                defaultEnabled: true,
                mandatory: true,
                supportedEfforts: ["high", "low"],
                supportsMaxTokens: false,
              },
            },
          ].filter(({ id }) =>
            socialModuleThreadId
              ? mockChatComponentState.orderModelIds.includes(id)
              : id.startsWith("openai/"),
          );
          return {
            data: {
              stageModelId: mockChatComponentState.fixedStageModelId,
              stageModelReasoning:
                mockChatComponentState.fixedStageModelReasoning,
              stageModelFixed: Boolean(
                mockChatComponentState.fixedStageModelId,
              ),
              auto: {
                id: "auto",
                name: "Auto",
                description: "Automatically select the best model.",
              },
              groups: models.length
                ? [{ id: "text", title: "Text", models }]
                : [],
            },
            isLoading: false,
          };
        },
      ),
      socialModuleProfileFindByIdChatFindByIdOpenrouterModelFavoriteFind:
        jest.fn(() => ({
          data: {
            favoriteModelIds: mockChatComponentState.favoriteModelIds,
          },
          isLoading: false,
        })),
      socialModuleProfileFindByIdChatFindByIdOpenrouterModelFavoriteUpdate:
        jest.fn(() => ({
          mutate: mockOpenRouterModelFavoriteUpdateMutate,
          isPending: false,
          isSuccess: false,
        })),
      socialModuleChatFindByIdThreadUpdate: jest.fn(() => {
        return {
          mutate: mockThreadUpdateMutate,
          isPending: false,
          isSuccess: false,
        };
      }),
      socialModuleProfileFindByIdChatFindByIdProfileFindByIdUpdate: jest.fn(
        () => {
          return {
            mutate: mockProfileUpdateMutate,
            mutateAsync: mockProfileUpdateMutateAsync,
            isPending: false,
          };
        },
      ),
      socialModuleProfileFindByIdChatFindByIdProfileFindByIdAvatarUpdate:
        jest.fn(() => {
          return {
            mutateAsync: mockProfileAvatarUpdateMutateAsync,
            isPending: false,
          };
        }),
      socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillFind: jest.fn(
        (request) => {
          mockProfileSkillFind(request);

          return {
            data: getTargetProfileSkills(request),
            isLoading: false,
            refetch: jest.fn(),
          };
        },
      ),
      socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillCreate:
        jest.fn(() => {
          return {
            mutateAsync: mockSocialSkillCreateMutateAsync,
            isPending: false,
          };
        }),
      socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUpdate:
        jest.fn(() => {
          return {
            mutateAsync: mockSocialSkillUpdateMutateAsync,
            isPending: false,
          };
        }),
      socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFind:
        jest.fn(() => {
          return {
            data: mockChatComponentState.knowledgeSources,
            isLoading: false,
            refetch: mockKnowledgeSourceFindRefetch,
          };
        }),
      socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceCreate:
        jest.fn(() => {
          return {
            mutate: mockKnowledgeSourceCreateMutate,
            mutateAsync: mockCreateKnowledgeWithFiles,
            isPending: false,
          };
        }),
      socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdUpdate:
        jest.fn(() => {
          return {
            mutate: mockKnowledgeSourceUpdateMutate,
            isPending: false,
          };
        }),
      socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdReindex:
        jest.fn(() => {
          return {
            mutateAsync: mockKnowledgeReindexDocumentMutateAsync,
            isPending: false,
          };
        }),
      socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdDelete:
        jest.fn(() => {
          return {
            mutateAsync: mockKnowledgeSourceDeleteMutateAsync,
            isPending: false,
          };
        }),
      socialModuleProfileFindByIdKnowledgeSourceFind: jest.fn(() => {
        return {
          data: mockChatComponentState.knowledgeSources,
          isLoading: false,
          refetch: mockKnowledgeSourceFindRefetch,
        };
      }),
      socialModuleProfileFindByIdKnowledgeSourceCreate: jest.fn(() => {
        return {
          mutate: mockKnowledgeSourceCreateMutate,
          isPending: false,
        };
      }),
      socialModuleProfileFindByIdKnowledgeSourceFindByIdUpdate: jest.fn(() => {
        return {
          mutate: mockKnowledgeSourceUpdateMutate,
          isPending: false,
        };
      }),
      socialModuleProfileFindByIdKnowledgeSourceFindByIdReindex: jest.fn(() => {
        return {
          mutateAsync: mockKnowledgeReindexDocumentMutateAsync,
          isPending: false,
        };
      }),
      socialModuleProfileFindByIdKnowledgeSourceFindByIdDelete: jest.fn(() => {
        return {
          mutateAsync: mockKnowledgeSourceDeleteMutateAsync,
          isPending: false,
        };
      }),
    },
    queryClient: {
      invalidateQueries: jest.fn(),
    },
  };
});

jest.mock("@sps/shared-frontend-client-api", () => {
  const actual = jest.requireActual("@sps/shared-frontend-client-api");
  const { QueryClient } = jest.requireActual("@tanstack/react-query");

  // A REAL QueryClient (issue #195): the cache helpers (appendToListQueries /
  // patchInListQueries / removeFromListQueries) must run their updater bodies
  // against real cached arrays so the cache specs can assert the resulting
  // array — not merely that setQueryData/getQueryCache were invoked. The
  // methods are spied (not replaced) so the existing call/no-call assertions
  // keep working while the real cache mutation still happens.
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, staleTime: Infinity },
    },
  });
  jest.spyOn(queryClient, "invalidateQueries");
  jest.spyOn(queryClient, "setQueryData");
  jest.spyOn(queryClient, "getQueryCache");

  return {
    ...actual,
    queryClient,
  };
});

export const mockSharedApiQueryClient = jest.requireMock(
  "@sps/shared-frontend-client-api",
).queryClient as import("@tanstack/react-query").QueryClient & {
  invalidateQueries: jest.Mock;
  setQueryData: jest.Mock;
  getQueryCache: jest.Mock;
};

jest.mock("@uiw/react-md-editor", () => {
  return {
    __esModule: true,
    default: function MDEditorMock({
      value,
      onChange,
      textareaProps,
    }: import("@uiw/react-md-editor").MDEditorProps) {
      return (
        <textarea
          aria-label={textareaProps?.["aria-label"]}
          value={value}
          onChange={(event) => onChange?.(event.target.value)}
        />
      );
    },
  };
});

interface RenderComponentOptions {
  language?: string;
  artificialIntelligenceOpponentProfile?: any | null;
  knowledgeAssistantProfile?: any | null;
  socialModuleMessagesAndActionsQuery?: any[];
  socialModuleThread?: any;
  supportHref?: string;
  onOrderThreadOpen?: IOrderThreadOpen;
  dialog?: IChatDialog;
  staffView?: boolean;
  serviceTask?: {
    status: string;
    assigneeKind: string;
    assigneeId?: string;
    storeMembership?: { variant: string };
  };
}

export function renderComponent(
  chatVariant:
    "default" | "knowledge" | "ai-chat" | "customer-work" | "store-employee",
  options: RenderComponentOptions = {},
) {
  // Timeline data now flows through the mocked SDK find queries consumed by
  // MessageTimelineSection (issue #195) — translate the legacy option shape
  // into mock query state instead of passing message arrays as props.
  const timelineItems = options.socialModuleMessagesAndActionsQuery || [];
  mockChatComponentState.socialModuleMessages = timelineItems
    .filter((item) => item.type === "message")
    .map((item) => ({
      ...item.data,
      authorProfileIds:
        item.data.authorProfileIds ??
        mockChatComponentState.profileMessageRelations
          .filter((relation) => relation.messageId === item.data.id)
          .map((relation) => relation.profileId),
    }));
  mockChatComponentState.socialModuleActions = timelineItems
    .filter((item) => item.type === "action")
    .map((item) => item.data);

  const thread = options.socialModuleThread ?? { id: "thread-1", metadata: {} };
  const view = (activeThread: typeof thread) => (
    <Component
      isServer={false}
      variant="social-module-profile-chat-message-list-default"
      language={options.language ?? "en"}
      data={{ id: "subject-1" } as any}
      socialModuleProfile={
        {
          id: "profile-1",
          slug: "user",
          variant: "default",
        } as any
      }
      artificialIntelligenceOpponentProfile={
        options.artificialIntelligenceOpponentProfile
      }
      knowledgeAssistantProfile={
        Object.prototype.hasOwnProperty.call(
          options,
          "knowledgeAssistantProfile",
        )
          ? options.knowledgeAssistantProfile
          : chatVariant === "knowledge"
            ? ({
                id: "assistant-profile-1",
                slug: "chat-gpt-1",
                variant: "artificial-intelligence",
                adminTitle: "Chat GPT 1",
              } as any)
            : null
      }
      socialModuleChat={
        {
          id: "chat-1",
          variant: chatVariant,
          chatMembership: { variant: "owner" },
          taskChatStaff: options.staffView,
          serviceTask: options.serviceTask,
          participants: mockChatComponentState.profiles,
        } as any
      }
      socialModuleThread={activeThread}
      socialModuleThreadId={activeThread.id}
      supportHref={options.supportHref}
      onOrderThreadOpen={options.onOrderThreadOpen}
      dialog={options.dialog}
    />
  );
  const result = render(view(thread));
  return {
    ...result,
    rerenderThread(activeThread: typeof thread) {
      result.rerender(view(activeThread));
    },
  };
}

export function resetChatComponentMocks() {
  jest.clearAllMocks();
  // Reset the real shared QueryClient cache between tests so seeded list
  // queries do not leak across cache specs (issue #195).
  mockSharedApiQueryClient.clear();
  mockCustomerWork.mockReset().mockReturnValue({});
  mockChangeCustomerWork.mockReset().mockResolvedValue(undefined);
  mockOrderWorkRead.mockReset().mockReturnValue({});
  mockOrderWorkContent.mockReset();
  mockMessageCreateMutate.mockReset();
  mockMessageDeleteMutate.mockReset();
  mockMessageUpdateMutate.mockReset();
  mockOpenRouterModelFavoriteUpdateMutate
    .mockReset()
    .mockImplementation(({ data }, options) => {
      mockChatComponentState.favoriteModelIds = data.favoriteModelIds;
      options?.onSuccess?.(data);
    });
  mockThreadUpdateMutate.mockReset();
  mockProfileSkillFind.mockReset();
  mockProfileUpdateMutate.mockReset();
  mockProfileAvatarUpdateMutateAsync.mockReset();
  mockProfileUpdateMutateAsync.mockReset();
  mockKnowledgeSourceUpdateMutate.mockReset();
  mockKnowledgeSourceCreateMutate.mockReset();
  mockCreateKnowledgeWithFiles.mockReset();
  mockAttachKnowledgeFiles.mockReset();
  mockKnowledgeReindexDocumentMutateAsync.mockReset();
  mockKnowledgeSourceDeleteMutateAsync.mockReset();
  mockKnowledgeSourceFindRefetch.mockReset();
  mockSocialSkillCreateMutateAsync.mockReset();
  mockSocialSkillUpdateMutateAsync.mockReset();
  mockProfilesToSkillsCreateMutateAsync.mockReset();
  mockToastError.mockReset();
  mockToastSuccess.mockReset();
  mockChatComponentState.favoriteModelIds = [];
  mockChatComponentState.fixedStageModelId = undefined;
  mockChatComponentState.fixedStageModelReasoning = undefined;
  mockChatComponentState.orderModelIds = ["openai/gpt-5.2"];
  window.localStorage.removeItem("sps.openrouter.modelFavorites.subject-1");
  mockChatComponentState.knowledgeSources = [];
  mockChatComponentState.profileMessageRelations = [];
  mockChatComponentState.profiles = [];
  mockChatComponentState.profileSkillRelations = [];
  mockChatComponentState.socialModuleActions = [];
  mockChatComponentState.socialModuleMessages = [];
  mockChatComponentState.socialSkills = [];
  mockKnowledgeReindexDocumentMutateAsync.mockResolvedValue({
    data: {
      indexed: 1,
      skipped: 0,
      dryRun: false,
      sources: [],
    },
  });
  mockKnowledgeSourceDeleteMutateAsync.mockResolvedValue({
    id: "document-1",
  });
  mockProfileUpdateMutate.mockImplementation((payload, options) => {
    options?.onSuccess?.({
      id: payload.targetSocialModuleProfileId,
      slug: "chat-gpt-1",
      variant: "artificial-intelligence",
      adminTitle: payload.data.adminTitle || "Chat GPT 1",
      title: payload.data.title || {},
      subtitle: payload.data.subtitle || {},
      description: payload.data.description || {},
    });
  });
  mockKnowledgeSourceCreateMutate.mockImplementation((payload, options) => {
    options?.onSuccess?.({
      id: "document-created-1",
      title: payload.data.title,
      content: payload.data.content,
      editable: payload.personal,
      description: payload.data.description,
      slug: "created-knowledge",
      adminTitle: payload.data.title,
      variant: "default",
      className: null,
      status: "imported",
      summary: null,
      tags: [],
      metadata: {},
      contentHash: "created-hash",
      lastIndexedAt: new Date("2026-01-01T10:00:00.000Z"),
    });
  });
  mockSocialSkillCreateMutateAsync.mockResolvedValue({
    id: "skill-created-1",
    title: "Created Skill",
    slug: "created-skill",
    description: "Created skill instructions",
  });
  mockProfilesToSkillsCreateMutateAsync.mockResolvedValue({
    id: "profile-skill-created-1",
  });
  mockSocialSkillUpdateMutateAsync.mockResolvedValue({
    id: "skill-updated-1",
  });

  window.HTMLElement.prototype.scrollTo = jest.fn();
  window.HTMLElement.prototype.scrollIntoView = jest.fn();
  window.requestAnimationFrame = (callback: FrameRequestCallback) => {
    callback(0);

    return 0;
  };
  (globalThis as any).ResizeObserver = class ResizeObserverMock {
    observe = jest.fn();
    unobserve = jest.fn();
    disconnect = jest.fn();
  };
}

jest.mock(
  "@sps/rbac/models/subject/sdk/client/src/lib/singlepage/social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/knowledge/source/find-by-id/files/update",
  () => ({
    action: () => ({ mutateAsync: mockAttachKnowledgeFiles, isPending: false }),
  }),
);

jest.mock("./components/KnowledgeSourceFiles", () => ({
  KnowledgeSourceFiles: () => null,
}));
