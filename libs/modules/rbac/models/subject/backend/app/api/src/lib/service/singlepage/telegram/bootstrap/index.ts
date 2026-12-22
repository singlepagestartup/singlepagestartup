import { z } from "zod";
import {
  RBAC_JWT_SECRET,
  RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS,
  RBAC_SECRET_KEY,
  TELEGRAM_SERVICE_BOT_TOKEN,
} from "@sps/shared-utils";
import { IModel as IRbacSubject } from "@sps/rbac/models/subject/sdk/model";
import { api as identityApi } from "@sps/rbac/models/identity/sdk/server";
import { api } from "@sps/rbac/models/subject/sdk/server";
import { IModel as ISocialModuleProfile } from "@sps/social/models/profile/sdk/model";
import { IModel as ISocialModuleChat } from "@sps/social/models/chat/sdk/model";
import {
  CLOSED_THREAD_VARIANT,
  type IModel as ISocialModuleThread,
} from "@sps/social/models/thread/sdk/model";
import { api as socialModuleProfileApi } from "@sps/social/models/profile/sdk/server";
import { api as socialModuleProfilesToChatsApi } from "@sps/social/relations/profiles-to-chats/sdk/server";
import { api as socialModuleChatApi } from "@sps/social/models/chat/sdk/server";
import { ORDER_SUPPORT_THREAD_VARIANT } from "@sps/social/relations/chats-to-threads/sdk/model";
import { IModel as ISocialModuleAttributeKey } from "@sps/social/models/attribute-key/sdk/model";
import { IModel as ISocialModuleAttribute } from "@sps/social/models/attribute/sdk/model";
import { api as socialModuleAttributeKeyApi } from "@sps/social/models/attribute-key/sdk/server";
import { api as socialModuleAttributeApi } from "@sps/social/models/attribute/sdk/server";
import { api as socialModuleAttributeKeysToAttributesApi } from "@sps/social/relations/attribute-keys-to-attributes/sdk/server";
import { api as socialModuleProfilesToAttributesApi } from "@sps/social/relations/profiles-to-attributes/sdk/server";
import { api as subjectsToIdentitiesApi } from "@sps/rbac/relations/subjects-to-identities/sdk/server";
import { api as subjectsToSocialModuleProfilesApi } from "@sps/rbac/relations/subjects-to-social-module-profiles/sdk/server";
import { Service as SubjectsToIdentitiesService } from "@sps/rbac/relations/subjects-to-identities/backend/app/api/src/lib/service";
import { Service as SubjectsToSocialModuleProfilesService } from "@sps/rbac/relations/subjects-to-social-module-profiles/backend/app/api/src/lib/service";
import type { SubjectServiceDependencies } from "../../index";
import { Service as IdentityService } from "@sps/rbac/models/identity/backend/app/api/src/lib/service";
import { OpenRouter } from "@sps/shared-third-parties";
import { isUniqueConstraintError, signJwt } from "@sps/backend-utils";

// A lost race against a natural-key unique index is resolved by replaying
// bootstrap: every step is find-or-create, so the retry observes the row the
// winning request just inserted instead of trying to insert it again.
//
// One request can lose several natural keys in a row, because a replay restarts
// from the first find-or-create and meets the next contended insert. A live
// concurrent forum_topic_created and /start pair lost four in sequence -
// identity, subject-identity link, profile, profile-to-chat - so the budget
// carries headroom over that, and the delays grow to pull a lock-stepped pair
// apart instead of retrying into the same collision.
const TELEGRAM_BOOTSTRAP_CONFLICT_RETRY_DELAYS_MS = [
  25, 50, 100, 200, 400, 800,
];

export interface IExecuteProps {
  fromId: string;
  chatId: string;
  messageText?: string;
  messageThreadId?: string;
  isTopicMessage?: boolean;
}

export interface IResult {
  rbacModuleSubject: IRbacSubject;
  personalAiRbacModuleSubject: IRbacSubject;
  socialModuleProfile: ISocialModuleProfile;
  personalAiSocialModuleProfile: ISocialModuleProfile;
  socialModuleChat: ISocialModuleChat;
  socialModuleThread: ISocialModuleThread;
  registration: boolean;
  isStartCommand: boolean;
}

type IFindById = (props: { id: string }) => Promise<IRbacSubject | null>;
type IResolvePersonalAiAgent = (props: {
  ownerRbacSubject: IRbacSubject;
  socialModuleChatId: string;
}) => Promise<{
  rbacModuleSubject: IRbacSubject;
  socialModuleProfile: ISocialModuleProfile;
}>;
type IEnsureProfileManagementAccess = (props: {
  ownerRbacSubjectId: string;
  socialModuleProfileId: string;
}) => Promise<unknown>;

export interface IConstructorProps {
  createOwnedChat: (
    subjectId: string,
    data: Partial<ISocialModuleChat>,
  ) => Promise<ISocialModuleChat>;
  findById: IFindById;
  withThreadPlacementLock: <T>(
    chatId: string,
    operation: () => Promise<T>,
  ) => Promise<T>;
  grantMember?: (
    chatId: string,
    subjectId: string,
    membershipId: string,
  ) => Promise<void>;
  grantThread?: (
    chatId: string,
    threadId: string,
    placementId: string,
  ) => Promise<void>;
  identity: IdentityService;
  social: Pick<
    SubjectServiceDependencies["modules"]["social"],
    | "attribute"
    | "attributeKey"
    | "attributeKeysToAttributes"
    | "chat"
    | "chatsToThreads"
    | "profile"
    | "profilesToAttributes"
    | "profilesToChats"
    | "thread"
  >;
  subjectsToIdentities: SubjectsToIdentitiesService;
  subjectsToSocialModuleProfiles: SubjectsToSocialModuleProfilesService;
  resolvePersonalAiAgent?: IResolvePersonalAiAgent;
  ensureProfileManagementAccess?: IEnsureProfileManagementAccess;
}

export class Service {
  private readonly createOwnedChat: IConstructorProps["createOwnedChat"];
  findById: IFindById;
  protected withThreadPlacementLock: IConstructorProps["withThreadPlacementLock"];
  protected grantMember: IConstructorProps["grantMember"];
  protected grantThread: IConstructorProps["grantThread"];
  identity: IdentityService;
  social: Pick<
    SubjectServiceDependencies["modules"]["social"],
    | "attribute"
    | "attributeKey"
    | "attributeKeysToAttributes"
    | "chat"
    | "chatsToThreads"
    | "profile"
    | "profilesToAttributes"
    | "profilesToChats"
    | "thread"
  >;
  subjectsToIdentities: SubjectsToIdentitiesService;
  subjectsToSocialModuleProfiles: SubjectsToSocialModuleProfilesService;
  resolvePersonalAiAgent: IResolvePersonalAiAgent;
  ensureProfileManagementAccess: IEnsureProfileManagementAccess;

  constructor(props: IConstructorProps) {
    this.createOwnedChat = props.createOwnedChat;
    this.findById = props.findById;
    this.withThreadPlacementLock = props.withThreadPlacementLock;
    this.grantMember = props.grantMember;
    this.grantThread = props.grantThread;
    this.identity = props.identity;
    this.social = props.social;
    this.subjectsToIdentities = props.subjectsToIdentities;
    this.subjectsToSocialModuleProfiles = props.subjectsToSocialModuleProfiles;
    this.resolvePersonalAiAgent =
      props.resolvePersonalAiAgent ||
      (async () => {
        throw new Error(
          "Configuration error. Telegram personal AI agent resolver is not configured.",
        );
      });
    this.ensureProfileManagementAccess =
      props.ensureProfileManagementAccess || (async () => undefined);
  }

  protected getSdkHeaders() {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY is not set");
    }

    return {
      "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
      "Cache-Control": "no-store",
    };
  }

  protected parseStartMessage(messageText?: string) {
    const text = typeof messageText === "string" ? messageText.trim() : "";
    const match = text.match(/^\/start(?:\s+(.+))?$/);
    const referralCode = match?.[1]?.trim() || "";

    return {
      isStartCommand: Boolean(match),
      referralCode,
    };
  }

  protected getFallbackTelegramThreadTitle(messageThreadId: string) {
    return `Telegram topic ${messageThreadId}`;
  }

  protected isFallbackTelegramThreadTitle(props: {
    title?: string | null;
    messageThreadId: string;
  }) {
    const title = props.title?.trim();

    if (!title) {
      return true;
    }

    return (
      title === "New Chat" ||
      title === this.getFallbackTelegramThreadTitle(props.messageThreadId)
    );
  }

  protected getTelegramThreadTitleSourceFromMessage(messageText?: string) {
    const text = messageText?.trim();

    if (!text) {
      return;
    }

    const knowledgeCommand = text.match(
      /^\/(?:knowledge|learn)(?:@[a-z0-9_]+)?(?:\s+([\s\S]+))?$/i,
    );

    if (knowledgeCommand) {
      return knowledgeCommand[1]?.trim() || undefined;
    }

    if (text.startsWith("/")) {
      return;
    }

    return text;
  }

  protected getFallbackThreadTitleFromMessage(messageText: string) {
    const words = messageText
      .replace(/\s+/g, " ")
      .trim()
      .split(" ")
      .filter(Boolean)
      .slice(0, 3);

    return `${words.join(" ") || "New thread"} 💬`.slice(0, 128).trim();
  }

  protected stripGeneratedThreadTitleFieldLabel(value: string) {
    return value.replace(/^['"]?title['"]?\s*:\s*/i, "").trim();
  }

  protected parseGeneratedThreadTitle(value: string) {
    const cleanValue = value
      .trim()
      .replace(/^```(?:json)?/i, "")
      .replace(/```$/i, "")
      .trim();
    let parsedTitle = cleanValue;

    try {
      const parsed = JSON.parse(cleanValue);

      if (parsed && typeof parsed.title === "string") {
        parsedTitle = parsed.title;
      }
    } catch {
      //
    }

    return this.stripGeneratedThreadTitleFieldLabel(parsedTitle);
  }

  protected sanitizeGeneratedThreadTitle(props: {
    generatedTitle?: string;
    messageText: string;
  }) {
    const rawTitle = props.generatedTitle?.trim();
    const fallbackTitle = this.getFallbackThreadTitleFromMessage(
      props.messageText,
    );

    if (!rawTitle) {
      return fallbackTitle;
    }

    const emojiMatch = rawTitle.match(/\p{Extended_Pictographic}/u);
    const emoji = emojiMatch?.[0] || "💬";
    const words = rawTitle
      .replace(/\p{Extended_Pictographic}/gu, " ")
      .replace(/["'`*_~#[\](){}<>]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .split(" ")
      .filter(Boolean)
      .slice(0, 3);

    if (!words.length) {
      return fallbackTitle;
    }

    return `${words.join(" ")} ${emoji}`.slice(0, 128).trim();
  }

  protected async generateTelegramThreadTitle(props: { messageText: string }) {
    const fallbackTitle = this.getFallbackThreadTitleFromMessage(
      props.messageText,
    );

    try {
      const openRouter = new OpenRouter();
      const result = await openRouter.generate({
        model: "openai/gpt-5.6-terra",
        max_tokens: 100,
        responseFormat: {
          type: "json_schema",
          json_schema: {
            name: "telegram_thread_title",
            strict: true,
            schema: {
              type: "object",
              properties: {
                title: {
                  type: "string",
                  minLength: 1,
                  maxLength: 100,
                },
              },
              required: ["title"],
              additionalProperties: false,
            },
          },
        },
        context: [
          {
            role: "system",
            content: [
              "Create a concise Telegram thread title that describes the user's topic or intent.",
              "Use 1 to 3 meaningful, complete words in the user's language, followed by one relevant emoji.",
              "Do not copy conversational prefixes or include labels such as title.",
              `Example: ${JSON.stringify({
                message: "Расскажи что ты умеешь?",
                title: "Возможности ассистента 🤖",
              })}.`,
              "Return only the requested structured object.",
            ].join(" "),
          },
          {
            role: "user",
            content: props.messageText.slice(0, 4000),
          },
        ],
      });

      if ("error" in result) {
        return fallbackTitle;
      }

      return this.sanitizeGeneratedThreadTitle({
        generatedTitle: this.parseGeneratedThreadTitle(result.text || ""),
        messageText: props.messageText,
      });
    } catch (error) {
      console.warn("telegram/bootstrap: failed to generate thread title", {
        error: error instanceof Error ? error.message : String(error),
      });

      return fallbackTitle;
    }
  }

  protected async editTelegramForumTopicTitle(props: {
    socialModuleChat: ISocialModuleChat;
    messageThreadId: string;
    title: string;
  }) {
    if (!TELEGRAM_SERVICE_BOT_TOKEN || !props.socialModuleChat.sourceSystemId) {
      return;
    }

    const response = await fetch(
      `https://api.telegram.org/bot${TELEGRAM_SERVICE_BOT_TOKEN}/editForumTopic`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          chat_id: props.socialModuleChat.sourceSystemId,
          message_thread_id: Number(props.messageThreadId),
          name: props.title,
        }),
      },
    );
    const payload = z
      .object({ ok: z.boolean(), description: z.string().optional() })
      .parse(await response.json());

    if (!response.ok || !payload.ok) {
      throw new Error(
        `Telegram topic sync error. ${payload?.description || response.statusText}`,
      );
    }
  }

  protected async applyGeneratedTitleToTelegramThread(props: {
    socialModuleChat: ISocialModuleChat;
    socialModuleThread: ISocialModuleThread;
    messageThreadId: string;
    messageText?: string;
    headers: Record<string, string>;
  }) {
    const currentTitle = props.socialModuleThread.title?.trim() || "";
    const repairedTitle =
      this.stripGeneratedThreadTitleFieldLabel(currentTitle);
    const shouldRepairTitle = Boolean(
      repairedTitle && repairedTitle !== currentTitle,
    );
    const titleSourceText = this.getTelegramThreadTitleSourceFromMessage(
      props.messageText,
    );

    if (
      !shouldRepairTitle &&
      (!titleSourceText ||
        !this.isFallbackTelegramThreadTitle({
          title: props.socialModuleThread.title,
          messageThreadId: props.messageThreadId,
        }))
    ) {
      return props.socialModuleThread;
    }

    let title;
    let attempt;
    if (shouldRepairTitle) {
      title = repairedTitle.slice(0, 128).trim();
    } else {
      const thread = props.socialModuleThread;
      attempt = { state: "generating", startedAt: new Date().toISOString() };
      const claimed = await this.social.thread.updateMetadataNamespace({
        id: thread.id,
        namespace: "automaticTitle",
        expectedValue: null,
        value: attempt,
      });
      if (!claimed || claimed.title !== thread.title) {
        return claimed ?? thread;
      }
      title = await this.generateTelegramThreadTitle({
        messageText: titleSourceText as string,
      });
    }

    if (!title || title === props.socialModuleThread.title) {
      return props.socialModuleThread;
    }

    const updatedThread = await this.social.thread.replaceTitle(
      props.socialModuleThread.id,
      props.socialModuleThread.title,
      title,
      attempt,
    );
    if (!updatedThread) {
      return props.socialModuleThread;
    }

    try {
      await this.editTelegramForumTopicTitle({
        socialModuleChat: props.socialModuleChat,
        messageThreadId: props.messageThreadId,
        title,
      });
    } catch (error) {
      console.warn("telegram/bootstrap: failed to mirror generated title", {
        threadId: props.socialModuleThread.id,
        messageThreadId: props.messageThreadId,
        error: error instanceof Error ? error.message : String(error),
      });
    }

    return {
      ...props.socialModuleThread,
      ...updatedThread,
    };
  }

  protected async findTelegramChats(chatId: string) {
    const chats = await this.social.chat.find({
      params: {
        filters: {
          and: [
            {
              column: "variant",
              method: "eq",
              value: "telegram",
            },
            {
              column: "sourceSystemId",
              method: "eq",
              value: chatId,
            },
          ],
        },
      },
    });

    return (chats || []) as ISocialModuleChat[];
  }

  protected async resolveTelegramChat(props: {
    privateChatOwnerId?: string;
    subjectId?: string;
    chatId: string;
    profileId: string;
    headers: Record<string, string>;
  }): Promise<ISocialModuleChat> {
    let chats = await this.findTelegramChats(props.chatId);

    if (!chats.length) {
      const data = {
        variant: "telegram",
        sourceSystemId: props.chatId,
        slug: `telegram-chat-${props.chatId}`,
      };
      const createdChat = props.privateChatOwnerId
        ? await this.createOwnedChat(props.privateChatOwnerId, data)
        : await socialModuleChatApi.create({
            data,
            options: { headers: props.headers },
          });
      chats = [createdChat];
    }

    if (chats.length > 1) {
      throw new Error(
        "Data integrity error. Multiple Telegram chats found for one source id",
      );
    }

    const chat = chats[0];
    const profileLinks = await this.social.profilesToChats.find({
      params: {
        filters: {
          and: [
            {
              column: "profileId",
              method: "eq",
              value: props.profileId,
            },
            {
              column: "chatId",
              method: "eq",
              value: chat.id,
            },
          ],
        },
      },
    });

    if (!profileLinks?.length) {
      if (props.subjectId && this.grantMember) {
        await this.withThreadPlacementLock(chat.id, async () => {
          const current = await this.social.profilesToChats.find({
            params: {
              filters: {
                and: [
                  { column: "profileId", method: "eq", value: props.profileId },
                  { column: "chatId", method: "eq", value: chat.id },
                ],
              },
            },
          });
          if (!current.length) {
            const placement = await this.social.profilesToChats.create({
              data: { profileId: props.profileId, chatId: chat.id },
            });
            await this.grantMember!(chat.id, props.subjectId!, placement.id);
          }
        });
      } else {
        await socialModuleProfilesToChatsApi.create({
          data: { profileId: props.profileId, chatId: chat.id },
          options: { headers: props.headers },
        });
      }
    }

    return chat;
  }

  protected async ensureDefaultThreadForChat(props: {
    chatId: string;
    headers: Record<string, string>;
  }): Promise<ISocialModuleThread> {
    return this.withThreadPlacementLock(props.chatId, async () => {
      const chatToThreads = await this.social.chatsToThreads.find({
        params: {
          filters: {
            and: [
              {
                column: "chatId",
                method: "eq",
                value: props.chatId,
              },
            ],
          },
        },
      });

      const threadIds = (chatToThreads ?? [])
        .filter(({ variant }) => variant !== ORDER_SUPPORT_THREAD_VARIANT)
        .map(({ threadId }) => threadId);
      const primaryThreadIds = new Set(
        (chatToThreads ?? [])
          .filter(({ variant }) => variant === "default")
          .map(({ threadId }) => threadId),
      );

      if (threadIds.length) {
        const threads = await this.social.thread.find({
          params: {
            filters: {
              and: [
                {
                  column: "id",
                  method: "inArray",
                  value: threadIds,
                },
              ],
            },
          },
        });

        const defaultThreads =
          threads?.filter((thread: ISocialModuleThread) => {
            return (
              thread.variant === "default" ||
              (thread.variant === CLOSED_THREAD_VARIANT &&
                primaryThreadIds.has(thread.id))
            );
          }) || [];

        if (defaultThreads.length > 1) {
          throw new Error(
            "Data integrity error. Multiple default threads found for one chat",
          );
        }

        if (defaultThreads.length === 1) {
          return defaultThreads[0];
        }
      }

      const thread = await this.social.thread.create({
        data: {
          variant: "default",
          title: "Default thread",
          slug: `telegram-thread-${props.chatId}-default`,
        },
      });

      const placement = await this.social.chatsToThreads.create({
        data: {
          chatId: props.chatId,
          threadId: thread.id,
          variant: "default",
        },
      });
      if (this.grantThread) {
        await this.grantThread(props.chatId, thread.id, placement.id);
      }

      return thread;
    });
  }

  protected async resolveThreadForTelegramMessage(props: {
    socialModuleChat: ISocialModuleChat;
    chatId: string;
    messageThreadId?: string;
    messageText?: string;
    headers: Record<string, string>;
  }): Promise<ISocialModuleThread> {
    const messageThreadId = props.messageThreadId?.trim();

    if (!messageThreadId) {
      return this.ensureDefaultThreadForChat({
        chatId: props.chatId,
        headers: props.headers,
      });
    }

    const thread = await this.withThreadPlacementLock(
      props.chatId,
      async () => {
        const chatToThreads = await this.social.chatsToThreads.find({
          params: {
            filters: {
              and: [
                {
                  column: "chatId",
                  method: "eq",
                  value: props.chatId,
                },
              ],
            },
          },
        });

        const threadIds =
          chatToThreads
            ?.map(
              (chatToThread: { threadId?: string }) => chatToThread.threadId,
            )
            .filter((threadId: string | undefined): threadId is string =>
              Boolean(threadId),
            ) || [];

        if (threadIds.length) {
          const threads = await this.social.thread.find({
            params: {
              filters: {
                and: [
                  {
                    column: "id",
                    method: "inArray",
                    value: threadIds,
                  },
                  {
                    column: "sourceSystemId",
                    method: "eq",
                    value: messageThreadId,
                  },
                ],
              },
            },
          });

          if (threads?.length) {
            if (threads.length > 1) {
              throw new Error(
                "Data integrity error. Multiple Telegram topic threads found for one chat",
              );
            }

            return threads[0] as ISocialModuleThread;
          }
        }

        const title = this.getFallbackTelegramThreadTitle(messageThreadId);
        const created = await this.social.thread.create({
          data: {
            variant: "telegram",
            title,
            sourceSystemId: messageThreadId,
            slug: `telegram-thread-${props.chatId}-${messageThreadId}`,
          },
        });

        const placement = await this.social.chatsToThreads.create({
          data: {
            chatId: props.chatId,
            threadId: created.id,
            variant: "telegram",
          },
        });
        if (this.grantThread) {
          await this.grantThread(props.chatId, created.id, placement.id);
        }
        return created;
      },
    );

    return this.applyGeneratedTitleToTelegramThread({
      socialModuleChat: props.socialModuleChat,
      socialModuleThread: thread,
      messageThreadId,
      messageText: props.messageText,
      headers: props.headers,
    });
  }

  protected async ensureTelegramAutomaticProfilesForChat(props: {
    ownerRbacSubjectId?: string;
    socialModuleChatId: string;
    personalAiSocialModuleProfile: ISocialModuleProfile;
    personalAiSubjectId?: string;
    headers: Record<string, string>;
  }) {
    const [existingRelations, telegramBotProfiles] = await Promise.all([
      this.social.profilesToChats.find({
        params: {
          filters: {
            and: [
              {
                column: "chatId",
                method: "eq",
                value: props.socialModuleChatId,
              },
            ],
          },
        },
      }),
      this.social.profile.find({
        params: {
          filters: {
            and: [
              {
                column: "slug",
                method: "eq",
                value: "telegram-bot",
              },
              {
                column: "variant",
                method: "eq",
                value: "agent",
              },
            ],
          },
          limit: 2,
        },
      }),
    ]);
    const telegramBotProfile = telegramBotProfiles?.[0] as
      ISocialModuleProfile | undefined;

    if ((telegramBotProfiles?.length || 0) > 1) {
      throw new Error(
        "Data integrity error. Multiple telegram-bot social profiles found",
      );
    }

    if (!telegramBotProfile) {
      console.warn(
        "telegram/bootstrap: telegram-bot system social.profile was not found",
        {
          socialModuleChatId: props.socialModuleChatId,
        },
      );
    }

    const requiredProfiles = [
      props.personalAiSocialModuleProfile,
      ...(telegramBotProfile ? [telegramBotProfile] : []),
    ];

    for (const requiredProfile of requiredProfiles) {
      const isConnected = existingRelations?.some(
        (relation) => relation.profileId === requiredProfile.id,
      );

      if (!isConnected) {
        if (
          requiredProfile.id === props.personalAiSocialModuleProfile.id &&
          props.personalAiSubjectId &&
          this.grantMember
        ) {
          await this.withThreadPlacementLock(
            props.socialModuleChatId,
            async () => {
              const current = await this.social.profilesToChats.find({
                params: {
                  filters: {
                    and: [
                      {
                        column: "profileId",
                        method: "eq",
                        value: requiredProfile.id,
                      },
                      {
                        column: "chatId",
                        method: "eq",
                        value: props.socialModuleChatId,
                      },
                    ],
                  },
                },
              });
              if (!current.length) {
                const placement = await this.social.profilesToChats.create({
                  data: {
                    profileId: requiredProfile.id,
                    chatId: props.socialModuleChatId,
                    variant: "telegram-personal-ai-agent",
                  },
                });
                await this.grantMember!(
                  props.socialModuleChatId,
                  props.personalAiSubjectId!,
                  placement.id,
                );
              }
            },
          );
          continue;
        }
        await socialModuleProfilesToChatsApi.create({
          data: {
            profileId: requiredProfile.id,
            chatId: props.socialModuleChatId,
            variant:
              requiredProfile.id === props.personalAiSocialModuleProfile.id
                ? "telegram-personal-ai-agent"
                : "telegram-system-agent",
          },
          options: {
            headers: props.headers,
          },
        });
      }
    }

    if (!props.ownerRbacSubjectId) {
      return;
    }

    const connectedProfileIds = Array.from(
      new Set(
        existingRelations
          ?.map((relation) => relation.profileId)
          .filter((profileId): profileId is string => Boolean(profileId)) || [],
      ),
    );
    let connectedProfiles;
    if (connectedProfileIds.length) {
      connectedProfiles = await this.social.profile.find({
        params: {
          filters: {
            and: [
              {
                column: "id",
                method: "inArray",
                value: connectedProfileIds,
              },
            ],
          },
        },
      });
    } else {
      connectedProfiles = [];
    }

    for (const profile of connectedProfiles || []) {
      if (
        profile.variant !== "artificial-intelligence" ||
        profile.id === props.personalAiSocialModuleProfile.id
      ) {
        continue;
      }

      await this.ensureProfileManagementAccess({
        ownerRbacSubjectId: props.ownerRbacSubjectId,
        socialModuleProfileId: profile.id,
      });
    }
  }

  /**
   * Creates the rbac.subject that owns a telegram identity.
   *
   * The identity link carries a unique index on the identity, so a request that
   * loses the race must not leave the subject it just created behind: the
   * subject is dropped before the conflict propagates to the bootstrap replay,
   * which then resolves the winning subject through the existing link.
   */
  protected async createSubjectForIdentity(props: {
    identityId: string;
    headers: Record<string, string>;
  }): Promise<IRbacSubject> {
    const subject = await api.create({
      data: {},
      options: { headers: props.headers },
    });

    try {
      await subjectsToIdentitiesApi.create({
        data: {
          subjectId: subject.id,
          identityId: props.identityId,
        },
        options: { headers: props.headers },
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        await api
          .delete({ id: subject.id, options: { headers: props.headers } })
          .catch((deleteError) => {
            console.warn(
              "telegram/bootstrap: could not drop the subject that lost the identity link",
              {
                subjectId: subject.id,
                identityId: props.identityId,
                error: deleteError,
              },
            );
          });
      }

      throw error;
    }

    return subject;
  }

  async execute(props: IExecuteProps): Promise<IResult> {
    return this.retryConflict(props, () => this.executeOnce(props));
  }

  async executeCustomer(fromId: string, issueAccessToken: boolean) {
    const headers = this.getSdkHeaders();
    const { subject } = await this.retryConflict(fromId, () =>
      this.resolveSubject(fromId, headers, true),
    );
    if (subject.variant !== "default") {
      throw new Error(
        "Forbidden error. Telegram customer identity is unavailable",
      );
    }
    let senderAccessToken: string | undefined;
    if (issueAccessToken) {
      if (!RBAC_JWT_SECRET) {
        throw new Error("Configuration error. RBAC_JWT_SECRET is not set");
      }
      senderAccessToken = await signJwt(
        {
          subjectId: subject.id,
          type: "access",
          lifetimeInSeconds: RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS,
        },
        RBAC_JWT_SECRET,
      );
    }
    return { id: subject.id, senderAccessToken };
  }

  private async retryConflict<T>(
    props: IExecuteProps | string,
    execute: () => Promise<T>,
  ): Promise<T> {
    const retryDelays = this.getConflictRetryDelays();
    let attempt = 0;
    do {
      try {
        return await execute();
      } catch (error) {
        const retryDelayMs = retryDelays[attempt];
        if (retryDelayMs === undefined || !isUniqueConstraintError(error)) {
          throw error;
        }
        attempt += 1;
        console.warn(
          "telegram/bootstrap: lost a concurrent natural key insert; replaying",
          {
            attempt,
            retryDelayMs,
            fromId: typeof props === "string" ? props : props.fromId,
            chatId: typeof props === "string" ? undefined : props.chatId,
            messageThreadId:
              typeof props === "string" ? undefined : props.messageThreadId,
          },
        );
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
      }
    } while (attempt <= retryDelays.length);
    throw new Error("Internal error. Telegram bootstrap retry exhausted");
  }

  protected getConflictRetryDelays() {
    return TELEGRAM_BOOTSTRAP_CONFLICT_RETRY_DELAYS_MS;
  }

  private async resolveSubject(
    fromId: string,
    headers: Record<string, string>,
    storefront = false,
  ) {
    let registration = false;
    let subject: IRbacSubject | null;

    const identities = await this.identity.find({
      params: {
        filters: {
          and: [
            {
              column: "account",
              method: "eq",
              value: fromId,
            },
            {
              column: "provider",
              method: "eq",
              value: "telegram",
            },
          ],
        },
      },
    });

    if (identities?.length) {
      if (identities.length > 1) {
        throw new Error(
          "Data integrity error. Multiple Telegram identities found for one account",
        );
      }

      const identity = identities[0];
      if (storefront && identity.usage === "outbound_api") {
        throw new Error(
          "Forbidden error. Telegram customer identity is unavailable",
        );
      }
      const subjectsToIdentities = await this.subjectsToIdentities.find({
        params: {
          filters: {
            and: [
              {
                column: "identityId",
                method: "eq",
                value: identity.id,
              },
            ],
          },
        },
      });

      if (subjectsToIdentities?.length) {
        if (subjectsToIdentities.length > 1) {
          throw new Error(
            "Data integrity error. Identity is linked to multiple subjects",
          );
        }

        subject = await this.findById({
          id: subjectsToIdentities[0].subjectId,
        });

        if (!subject) {
          throw new Error(
            "Internal error. Subject not found for the given identity link",
          );
        }
      } else {
        subject = await this.createSubjectForIdentity({
          identityId: identity.id,
          headers,
        });
      }
    } else {
      const identity = await identityApi.create({
        data: {
          account: fromId,
          provider: "telegram",
        },
        options: { headers },
      });

      subject = await this.createSubjectForIdentity({
        identityId: identity.id,
        headers,
      });

      registration = true;
    }

    return { registration, subject };
  }

  protected async executeOnce(props: IExecuteProps): Promise<IResult> {
    if (!props.fromId) {
      throw new Error("Validation error. 'fromId' is required");
    }
    if (!props.chatId) {
      throw new Error("Validation error. 'chatId' is required");
    }

    const headers = this.getSdkHeaders();
    const { registration, subject } = await this.resolveSubject(
      props.fromId,
      headers,
    );
    let profile: ISocialModuleProfile | null = null;

    const subjectToProfiles = await this.subjectsToSocialModuleProfiles.find({
      params: {
        filters: {
          and: [
            {
              column: "subjectId",
              method: "eq",
              value: subject.id,
            },
          ],
        },
      },
    });

    if (subjectToProfiles?.length) {
      const socialModuleProfiles = await this.social.profile.find({
        params: {
          filters: {
            and: [
              {
                column: "id",
                method: "inArray",
                value: subjectToProfiles.map(
                  (item) => item.socialModuleProfileId,
                ),
              },
              {
                column: "variant",
                method: "eq",
                value: "telegram",
              },
            ],
          },
        },
      });

      if (socialModuleProfiles?.length) {
        if (socialModuleProfiles.length > 1) {
          throw new Error(
            "Data integrity error. Multiple Telegram profiles found for one subject",
          );
        }

        profile = socialModuleProfiles[0];
      } else {
        profile = await socialModuleProfileApi.create({
          data: {
            variant: "telegram",
            slug: `telegram-profile-${subject.id}`,
          },
          options: { headers },
        });

        await subjectsToSocialModuleProfilesApi.create({
          data: {
            subjectId: subject.id,
            socialModuleProfileId: profile.id,
          },
          options: { headers },
        });
      }
    } else {
      profile = await socialModuleProfileApi.create({
        data: {
          variant: "telegram",
          slug: `telegram-profile-${subject.id}`,
        },
        options: { headers },
      });

      await subjectsToSocialModuleProfilesApi.create({
        data: {
          subjectId: subject.id,
          socialModuleProfileId: profile.id,
        },
        options: { headers },
      });
    }

    if (!profile) {
      throw new Error(
        "Internal error. Social module profile not initialized for subject",
      );
    }

    const { isStartCommand, referralCode } = this.parseStartMessage(
      props.messageText,
    );

    if (isStartCommand && referralCode) {
      let socialModuleReferrerAttributeKey: ISocialModuleAttributeKey;

      const socialModuleAttributeKeys = await this.social.attributeKey.find({
        params: {
          filters: {
            and: [
              {
                column: "slug",
                method: "eq",
                value: "referrer",
              },
            ],
          },
        },
      });

      if (socialModuleAttributeKeys?.length) {
        socialModuleReferrerAttributeKey = socialModuleAttributeKeys[0];
      } else {
        socialModuleReferrerAttributeKey =
          await socialModuleAttributeKeyApi.create({
            data: {
              adminTitle: "Referrer",
              title: {
                ru: "Реферрер",
                en: "Referrer",
              },
              slug: "referrer",
            },
            options: { headers },
          });
      }

      let socialModuleReferrerAttribute: ISocialModuleAttribute;

      const socialModuleAttributes = await this.social.attribute.find({
        params: {
          filters: {
            and: [
              {
                column: "slug",
                method: "eq",
                value: `${profile.id}-invitedby-${referralCode}`,
              },
            ],
          },
        },
      });

      if (socialModuleAttributes?.length) {
        socialModuleReferrerAttribute = socialModuleAttributes[0];
      } else {
        socialModuleReferrerAttribute = await socialModuleAttributeApi.create({
          data: {
            adminTitle: `${profile.id} | Referral Code | ${referralCode}`,
            string: {
              ru: referralCode,
              en: referralCode,
            },
            slug: `${profile.id}-invitedby-${referralCode}`,
          },
          options: { headers },
        });
      }

      const socialModuleAttributeKeysToAttributes =
        await this.social.attributeKeysToAttributes.find({
          params: {
            filters: {
              and: [
                {
                  column: "attributeKeyId",
                  method: "eq",
                  value: socialModuleReferrerAttributeKey.id,
                },
                {
                  column: "attributeId",
                  method: "eq",
                  value: socialModuleReferrerAttribute.id,
                },
              ],
            },
          },
        });

      if (!socialModuleAttributeKeysToAttributes?.length) {
        await socialModuleAttributeKeysToAttributesApi.create({
          data: {
            attributeKeyId: socialModuleReferrerAttributeKey.id,
            attributeId: socialModuleReferrerAttribute.id,
          },
          options: { headers },
        });
      }

      const socialModuleProfilesToAttributes =
        await this.social.profilesToAttributes.find({
          params: {
            filters: {
              and: [
                {
                  column: "profileId",
                  method: "eq",
                  value: profile.id,
                },
                {
                  column: "attributeId",
                  method: "eq",
                  value: socialModuleReferrerAttribute.id,
                },
              ],
            },
          },
        });

      if (!socialModuleProfilesToAttributes?.length) {
        await socialModuleProfilesToAttributesApi.create({
          data: {
            profileId: profile.id,
            attributeId: socialModuleReferrerAttribute.id,
          },
          options: { headers },
        });
      }
    }

    const chat = await this.resolveTelegramChat({
      subjectId: subject.id,
      privateChatOwnerId:
        props.fromId === props.chatId ? subject.id : undefined,
      chatId: props.chatId,
      profileId: profile.id,
      headers,
    });

    if (!chat) {
      throw new Error(
        "Internal error. Social module chat not initialized for profile",
      );
    }

    const personalAiAgent = await this.resolvePersonalAiAgent({
      ownerRbacSubject: subject,
      socialModuleChatId: chat.id,
    });

    await this.ensureTelegramAutomaticProfilesForChat({
      ownerRbacSubjectId: subject.id,
      socialModuleChatId: chat.id,
      personalAiSocialModuleProfile: personalAiAgent.socialModuleProfile,
      personalAiSubjectId: personalAiAgent.rbacModuleSubject.id,
      headers,
    });

    const thread = await this.resolveThreadForTelegramMessage({
      socialModuleChat: chat,
      chatId: chat.id,
      messageThreadId: props.messageThreadId,
      messageText: props.messageText,
      headers,
    });

    return {
      rbacModuleSubject: subject,
      personalAiRbacModuleSubject: personalAiAgent.rbacModuleSubject,
      socialModuleProfile: profile,
      personalAiSocialModuleProfile: personalAiAgent.socialModuleProfile,
      socialModuleChat: chat,
      socialModuleThread: thread,
      registration,
      isStartCommand,
    };
  }
}
