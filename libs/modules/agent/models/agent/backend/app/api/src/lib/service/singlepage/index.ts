import type { ITelegramButtonScope } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/telegram/buttons";
import "reflect-metadata";
import { inject, injectable } from "inversify";
import {
  TELEGRAM_SERVICE_BOT_USERNAME,
  NEXT_PUBLIC_API_SERVICE_URL,
  RBAC_JWT_SECRET,
  RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS,
  RBAC_SECRET_KEY,
  TELEGRAM_SERVICE_REQUIRED_SUBSCRIPTION_CHANNEL_NAME,
  TELEGRAM_SERVICE_REQUIRED_SUBSCRIPTION_CHANNEL_LINK,
  TELEGRAM_SERVICE_REQUIRED_SUBSCRIPTION_CHANNEL_ID,
  telegramBotServiceMessages,
} from "@sps/shared-utils";
import { getLocalizedAlternativeText } from "@sps/shared-utils/localized-text";
import { CRUDService, DI } from "@sps/shared-backend-api";
import { createModules } from "@sps/agent/backend/app/api/src/lib/modules";
import { Table } from "@sps/agent/models/agent/backend/repository/database";
import { Repository } from "../../repository";
import { IModel as ISocialModuleProfile } from "@sps/social/models/profile/sdk/model";
import { IModel as ISocialModuleChat } from "@sps/social/models/chat/sdk/model";
import {
  IModel as ISocialModuleMessage,
  isSocialMessageExcludedFromOpenRouter,
  withSocialMessageSystemMetadata,
} from "@sps/social/models/message/sdk/model";
import {
  IModel as ISocialModuleThread,
  selectPrimaryLinkedThread,
} from "@sps/social/models/thread/sdk/model";
import { IModel as ISocialModuleAction } from "@sps/social/models/action/sdk/model";
import { type IModel as IRbacModuleSubject } from "@sps/rbac/models/subject/sdk/model";
import { IModel as IEcommerceModuleProduct } from "@sps/ecommerce/models/product/sdk/model";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import { api as socialModuleThreadApi } from "@sps/social/models/thread/sdk/server";
import { api as socialModuleMessageApi } from "@sps/social/models/message/sdk/server";
import { api as socialModuleChatsToThreadsApi } from "@sps/social/relations/chats-to-threads/sdk/server";
import { api as socialModuleThreadsToMessagesApi } from "@sps/social/relations/threads-to-messages/sdk/server";
import { IModel as IEcommerceModuleProductsToFileStorageFiles } from "@sps/ecommerce/relations/products-to-file-storage-module-files/sdk/model";
import {
  defaultSocialModulePersonalAssistantVariant,
  IModel as IFileStorageModuleFile,
} from "@sps/file-storage/models/file/sdk/model";
import { api as notificationModuleNotificationApi } from "@sps/notification/models/notification/sdk/server";
import { blobifyFiles, logger, signJwt } from "@sps/backend-utils";
import { AgentDI, type ITelegramConversationRuntime } from "../../di";
import {
  type ITelegramRequiredSubscriptionChannelConfiguration,
  resolveTelegramRequiredSubscriptionChannelConfiguration,
} from "./telegram-required-subscription-channel";
import {
  TELEGRAM_ASSISTANT_CALLBACK_PREFIX,
  type ITelegramConversationKey,
} from "./telegram-conversation";
import { Service as TelegramAssistantConversation } from "../startup/telegram-assistant-conversation";
import type {
  ITelegramAssistantConversationContext,
  ITelegramAssistantConversationTransport,
} from "./telegram-assistant-conversation";
import {
  telegramCommandSender,
  telegramCreatedThreadSlug,
  telegramMessageSenderId,
  telegramReplySource,
} from "./telegram-message";
import { Service as CronQueue } from "../startup/cron-queue";
import { Service as AgentRun } from "../startup/agent-run";

const activeSubscriptionProductsCheckoutMessage =
  "Checking out order has active subscription products.";

interface ISocialModuleTelegramMessageData {
  description: string;
  metadata?: Record<string, unknown>;
  interaction?:
    | {
        inline_keyboard: {
          text: string;
          url?: string;
          callback_data?: string;
          copy_text?: {
            text: string;
          };
        }[][];
      }
    | {
        keyboard: {
          text: string;
          url?: string;
          callback_data?: string;
        }[][];
      };
  files?: File[];
}

export type ITelegramBotReplyContext = {
  jwtToken: string;
  rbacModuleSubject: IRbacModuleSubject;
  shouldReplySocialModuleProfile: ISocialModuleProfile;
  socialModuleChat: ISocialModuleChat;
  socialModuleThreadId?: string;
  messageFromSocialModuleProfile: ISocialModuleProfile | null;
} & (
  | {
      socialModuleMessage: ISocialModuleMessage;
    }
  | {
      socialModuleAction: ISocialModuleAction;
    }
);

type ITelegramConversationSourceContext = {
  shouldReplySocialModuleProfile: ISocialModuleProfile;
  socialModuleChat: ISocialModuleChat;
  socialModuleThreadId?: string;
  messageFromSocialModuleProfile: ISocialModuleProfile | null;
} & (
  | { socialModuleMessage: ISocialModuleMessage }
  | { socialModuleAction: ISocialModuleAction }
);

export type TTelegramCommandTarget = "telegram-bot" | "artificial-intelligence";

export type ITelegramCommandMessageContext = ITelegramBotReplyContext & {
  socialModuleMessage: ISocialModuleMessage;
  command: string;
  args: string;
};

export type ITelegramCommandCallbackContext = ITelegramBotReplyContext & {
  socialModuleAction: ISocialModuleAction;
  command: string;
};

export interface ITelegramCommandDefinition {
  command: string;
  description: string;
  target: TTelegramCommandTarget;
  conversationId?: string;
  handleMessage?: (props: ITelegramCommandMessageContext) => Promise<unknown>;
  handleCallbackQuery?: (
    props: ITelegramCommandCallbackContext,
  ) => Promise<unknown>;
  enabled?: boolean;
}

export type ITelegramCommandDefinitionOverride = Pick<
  ITelegramCommandDefinition,
  "command"
> &
  Partial<Omit<ITelegramCommandDefinition, "command">>;

export interface ITelegramPublishedCommand {
  command: string;
  description: string;
}

@injectable()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  telegramConversationRuntime: ITelegramConversationRuntime;
  agentRun: AgentRun;
  cronQueue: CronQueue;

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  constructor(
    @inject(DI.IRepository) repository: Repository,
    @inject(AgentDI.ITelegramConversationRuntime)
    telegramConversationRuntime: ITelegramConversationRuntime,
  ) {
    super(repository);
    this.telegramConversationRuntime = telegramConversationRuntime;
    const getChannel = () => this.modules.broadcast.channel;
    this.agentRun = new AgentRun({
      get channel() {
        return getChannel();
      },
    });
    this.cronQueue = new CronQueue(repository, this.agentRun);
  }

  async expireBroadcastMessages() {
    await this.modules.fileStorage.file.drainObjectCleanup();
    return this.modules.broadcast.channel.deleteExpired();
  }

  statusMessages = telegramBotServiceMessages;

  protected getTelegramRequiredSubscriptionChannelConfiguration(): ITelegramRequiredSubscriptionChannelConfiguration {
    return resolveTelegramRequiredSubscriptionChannelConfiguration({
      id: TELEGRAM_SERVICE_REQUIRED_SUBSCRIPTION_CHANNEL_ID,
      name: TELEGRAM_SERVICE_REQUIRED_SUBSCRIPTION_CHANNEL_NAME,
      link: TELEGRAM_SERVICE_REQUIRED_SUBSCRIPTION_CHANNEL_LINK,
    });
  }

  protected getTelegramCommandDefinitions(): ITelegramCommandDefinition[] {
    return [
      {
        command: "/start",
        description: "Начать работу с ботом",
        target: "telegram-bot",
        handleMessage: async (props) => {
          await this.telegramBotWelcomeMessageCreate(props);
          await new Promise((resolve) => {
            setTimeout(resolve, 4_000);
          });
          return this.telegramBotWelcomeMessageWithKeyboardCreate(props);
        },
      },
      {
        command: "/help",
        description: "Показать справку",
        target: "telegram-bot",
        handleMessage: (props) =>
          this.telegramBotHelpMessageWithKeyboardCreate(props),
        handleCallbackQuery: (props) =>
          this.telegramBotHelpMessageWithKeyboardCreate(props),
      },
      {
        command: "/referral",
        description: "Открыть реферальную программу",
        target: "telegram-bot",
        handleMessage: (props) =>
          this.telegramBotReferralMessageWithKeyboardCreate(props),
        handleCallbackQuery: (props) =>
          this.telegramBotReferralMessageWithKeyboardCreate(props),
      },
      {
        command: "/new",
        description: "Начать новый контекст диалога",
        target: "telegram-bot",
        handleMessage: (props) =>
          this.telegramBotReplyMessageCreate({
            ...props,
            data: {
              description: this.statusMessages.openRouterContextResetByNew.ru,
            },
          }),
      },
      {
        command: "/assistant",
        description: "Управлять AI-ассистентом",
        target: "telegram-bot",
        conversationId: "assistant-profile-management",
        handleMessage: (props) =>
          this.telegramAssistantConversationEnter(props),
      },
      ...["/cancel", "/exit", "/stop"].map(
        (command): ITelegramCommandDefinition => {
          const descriptions: Record<string, string> = {
            "/cancel": "Отменить текущий диалог",
            "/exit": "Завершить текущий диалог",
            "/stop": "Остановить текущий диалог",
          };

          return {
            command,
            description: descriptions[command],
            target: "telegram-bot",
            conversationId: "assistant-profile-management",
            handleMessage: (props) =>
              this.telegramAssistantConversationExit(props),
          };
        },
      ),
      ...["/threads", "/thread_new", "/thread_rename", "/thread_delete"].map(
        (command): ITelegramCommandDefinition => {
          const descriptions: Record<string, string> = {
            "/threads": "Показать треды",
            "/thread_new": "Создать тред",
            "/thread_rename": "Переименовать текущий тред",
            "/thread_delete": "Удалить текущий тред",
          };

          return {
            command,
            description: descriptions[command],
            target: "telegram-bot",
            handleMessage: (props) =>
              this.telegramBotThreadCommandReplyMessageCreate(props),
          };
        },
      ),
      {
        command: "/knowledge",
        description: "Использовать знания профиля",
        target: "artificial-intelligence",
      },
      {
        command: "/learn",
        description: "Добавить сообщение в знания профиля",
        target: "artificial-intelligence",
      },
    ];
  }

  protected mergeTelegramCommandDefinitions(props: {
    base: ITelegramCommandDefinition[];
    overrides: ITelegramCommandDefinitionOverride[];
  }) {
    const definitions = new Map<string, ITelegramCommandDefinition>();

    for (const definition of props.base) {
      definitions.set(definition.command.toLowerCase(), definition);
    }

    for (const override of props.overrides) {
      const key = override.command.toLowerCase();
      const definition = definitions.get(key);

      if (!definition && (!override.description || !override.target)) {
        throw new Error(
          `Configuration error. New Telegram command ${override.command} requires description and target`,
        );
      }

      definitions.set(key, {
        ...definition,
        ...override,
      } as ITelegramCommandDefinition);
    }

    return [...definitions.values()].filter(
      (definition) => definition.enabled !== false,
    );
  }

  telegramPublishedCommandsFind(): ITelegramPublishedCommand[] {
    return this.getTelegramCommandDefinitions().map((definition) => {
      const command = definition.command.replace(/^\//, "").trim();
      const description = definition.description.trim();

      if (!/^[a-z0-9_]{1,32}$/.test(command)) {
        throw new Error(
          `Configuration error. Invalid Telegram command: ${definition.command}`,
        );
      }

      if (!description || description.length > 256) {
        throw new Error(
          `Configuration error. Invalid Telegram command description: ${definition.command}`,
        );
      }

      return {
        command,
        description,
      };
    });
  }

  protected findTelegramCommandDefinition(props: {
    description?: string | null;
  }) {
    const parsedCommand = this.parseTelegramBotCommand(props);

    if (!parsedCommand) {
      return;
    }

    const definition = this.getTelegramCommandDefinitions().find(
      (item) =>
        item.command.toLowerCase() === parsedCommand.command.toLowerCase(),
    );

    if (!definition || definition.enabled === false) {
      return;
    }

    return {
      definition,
      parsedCommand,
    };
  }

  protected collectErrorMessages(error: unknown): string[] {
    const messages = new Set<string>();
    const seen = new WeakSet<object>();

    const visit = (value: unknown) => {
      if (!value) {
        return;
      }

      if (typeof value === "string") {
        messages.add(value);

        try {
          visit(JSON.parse(value));
        } catch {
          //
        }

        return;
      }

      if (value instanceof Error) {
        visit(value.message);
        visit((value as { cause?: unknown }).cause);
        return;
      }

      if (Array.isArray(value)) {
        for (const item of value) {
          visit(item);
        }

        return;
      }

      if (typeof value === "object") {
        if (seen.has(value)) {
          return;
        }

        seen.add(value);

        const payload = value as {
          message?: unknown;
          error?: unknown;
          data?: unknown;
          cause?: unknown;
        };

        visit(payload.message);
        visit(payload.error);
        visit(payload.data);
        visit(payload.cause);
      }
    };

    visit(error);

    return Array.from(messages);
  }

  protected isActiveSubscriptionProductsCheckoutError(error: unknown) {
    return this.collectErrorMessages(error).some((message) => {
      return message.includes(activeSubscriptionProductsCheckoutMessage);
    });
  }

  protected activeSubscriptionProductsCheckoutTelegramMessage() {
    return (
      this.statusMessages.ecommerceModuleOrderAlreadyHaveSubscription?.ru ||
      "У вас уже есть активная подписка."
    );
  }

  async telegramBotEffect(
    description: string | null,
    key: ITelegramConversationKey,
  ) {
    const command = this.findTelegramCommandDefinition({
      description,
    })?.definition;
    if (command?.target === "telegram-bot" && command.handleMessage) {
      // Only presentation commands can run after the user's request has ended.
      const presentation = ["/start", "/help", "/referral", "/new"].includes(
        command.command,
      );
      return { requiresSender: !presentation };
    }
    if ((await this.telegramConversationRuntime?.get(key))?.editor)
      return { requiresSender: true };
    return;
  }

  async telegramMessageEffect(
    props: ITelegramConversationSourceContext & {
      socialModuleMessage: ISocialModuleMessage;
    },
    senderId: string,
  ) {
    if (
      props.socialModuleChat.variant !== "telegram" ||
      !props.messageFromSocialModuleProfile ||
      !props.socialModuleThreadId
    )
      return;
    const key = {
      chatId: props.socialModuleChat.id,
      threadId: props.socialModuleThreadId,
      senderProfileId: props.messageFromSocialModuleProfile.id,
    };
    const description = props.socialModuleMessage.description;
    if (props.shouldReplySocialModuleProfile.slug === "telegram-bot") {
      return this.telegramBotEffect(description, key);
    }
    if (
      props.shouldReplySocialModuleProfile.variant !==
        "artificial-intelligence" ||
      !description?.trim() ||
      this.findTelegramCommandDefinition({ description })?.definition.target ===
        "telegram-bot" ||
      (await this.telegramConversationRuntime?.get(key))?.editor
    )
      return;
    const setting = this.getTelegramRequiredSubscriptionChannelConfiguration();
    if (setting.isPartiallyConfigured)
      throw new Error(
        "Configuration error. Telegram required subscription information is incomplete",
      );
    if (
      setting.isConfigured &&
      (await this.telegramSubscriptionMissing(senderId))
    )
      return { requiresSender: false };
    return;
  }

  private async telegramSubscriptionMissing(senderId: string) {
    const [roles, memberships] = await Promise.all([
      this.modules.rbac.role.find({
        params: {
          filters: {
            and: [
              {
                column: "slug",
                method: "eq",
                value: "required-telegram-channel-subscriber",
              },
            ],
          },
        },
      }),
      this.modules.rbac.subjectsToRoles.find({
        params: {
          filters: {
            and: [{ column: "subjectId", method: "eq", value: senderId }],
          },
        },
      }),
    ]);
    const role = roles.find(
      (role) => role.slug === "required-telegram-channel-subscriber",
    );
    return Boolean(
      role && !memberships.some((link) => link.roleId === role.id),
    );
  }

  async agentSocialModuleProfileHandler(
    props:
      | {
          shouldReplySocialModuleProfile: ISocialModuleProfile;
          socialModuleChat: ISocialModuleChat;
          socialModuleMessage: ISocialModuleMessage;
          socialModuleThreadId?: string;
          messageFromSocialModuleProfile: ISocialModuleProfile | null;
        }
      | {
          shouldReplySocialModuleProfile: ISocialModuleProfile;
          socialModuleChat: ISocialModuleChat;
          socialModuleAction: ISocialModuleAction;
          socialModuleThreadId?: string;
          messageFromSocialModuleProfile: ISocialModuleProfile | null;
        },
    recipient?: IRbacModuleSubject,
  ) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY not set");
    }

    if (!RBAC_JWT_SECRET) {
      throw new Error("Configuration error. RBAC_JWT_SECRET not set");
    }

    if (!RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS) {
      throw new Error(
        "Configuration error. RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS not set",
      );
    }

    let rbacModuleSubject: IRbacModuleSubject | null | undefined = recipient;
    if (!rbacModuleSubject) {
      const rbacModuleSubjectsToSocialModuleProfiles =
        await this.modules.rbac.subjectsToSocialModuleProfiles.find({
          params: {
            filters: {
              and: [
                {
                  column: "socialModuleProfileId",
                  method: "eq",
                  value: props.shouldReplySocialModuleProfile.id,
                },
              ],
            },
          },
        });

      if (!rbacModuleSubjectsToSocialModuleProfiles?.length) {
        logger.warn(
          "agentSocialModuleProfileHandler: missing RBAC subject relation for automatic social profile",
          {
            socialModuleProfileId: props.shouldReplySocialModuleProfile.id,
            socialModuleProfileSlug: props.shouldReplySocialModuleProfile.slug,
            socialModuleChatId: props.socialModuleChat.id,
          },
        );

        return;
      }

      rbacModuleSubject = await this.modules.rbac.subject.findById({
        id: rbacModuleSubjectsToSocialModuleProfiles[0].subjectId,
      });
    }
    if (!rbacModuleSubject) {
      return;
    }

    const jwtToken = await signJwt(
      {
        subjectId: rbacModuleSubject.id,
        type: "access",
        lifetimeInSeconds: RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS,
      },
      RBAC_JWT_SECRET,
    );

    const telegramCommand =
      "socialModuleMessage" in props
        ? this.findTelegramCommandDefinition({
            description: props.socialModuleMessage.description,
          })
        : undefined;
    let telegramConversationKey;
    if (
      props.socialModuleChat.variant === "telegram" &&
      this.telegramConversationRuntime
    ) {
      telegramConversationKey =
        await this.resolveTelegramConversationKey(props);
    } else {
      telegramConversationKey = undefined;
    }
    let activeTelegramConversation;
    if (telegramConversationKey) {
      activeTelegramConversation = await this.telegramConversationRuntime.get(
        telegramConversationKey,
      );
    } else {
      activeTelegramConversation = undefined;
    }

    if (props.shouldReplySocialModuleProfile.slug === "telegram-bot") {
      if ("socialModuleMessage" in props) {
        if (telegramCommand?.definition.target === "telegram-bot") {
          await this.markTelegramSystemMessage({
            socialModuleMessage: props.socialModuleMessage,
            source: "agent.telegram.command",
          });
          await this.telegramBotCommandReplyMessageCreate({
            jwtToken,
            rbacModuleSubject,
            shouldReplySocialModuleProfile:
              props.shouldReplySocialModuleProfile,
            socialModuleChat: props.socialModuleChat,
            socialModuleMessage: props.socialModuleMessage,
            socialModuleThreadId: props.socialModuleThreadId,
            messageFromSocialModuleProfile:
              props.messageFromSocialModuleProfile,
          });
        } else if (activeTelegramConversation?.editor) {
          await this.markTelegramSystemMessage({
            socialModuleMessage: props.socialModuleMessage,
            source: "agent.telegram.assistant-conversation",
          });
          const replyContext: ITelegramBotReplyContext = {
            ...props,
            jwtToken,
            rbacModuleSubject,
          };
          const conversationContext =
            await this.getTelegramAssistantConversationContext({
              ...replyContext,
              telegramConversationKey,
            });
          await this.getTelegramAssistantConversation().handleMessage(
            conversationContext,
            props.socialModuleMessage,
            this.getTelegramAssistantConversationTransport(replyContext),
          );
        }
      } else if (
        props.socialModuleAction.payload?.input?.kind === "telegram-control" &&
        props.socialModuleThreadId
      ) {
        await this.telegramBotCallbackQueryHandler({
          ...props,
          jwtToken,
          rbacModuleSubject,
        });
      }
    } else if (
      props.shouldReplySocialModuleProfile.variant === "artificial-intelligence"
    ) {
      if ("socialModuleMessage" in props) {
        if (activeTelegramConversation?.editor) {
          return;
        }

        if (telegramCommand?.definition.target === "telegram-bot") {
          return;
        }

        if (!props.socialModuleMessage.description?.trim()) {
          return;
        }

        await this.telegramSubscriptionNotice({
          jwtToken,
          rbacModuleSubject,
          shouldReplySocialModuleProfile: props.shouldReplySocialModuleProfile,
          socialModuleChat: props.socialModuleChat,
          socialModuleMessage: props.socialModuleMessage,
          socialModuleThreadId: props.socialModuleThreadId,
          messageFromSocialModuleProfile: props.messageFromSocialModuleProfile,
        });
      }
    }
  }

  async telegramBotCommandReplyMessageCreate(props: {
    jwtToken: string;
    rbacModuleSubject: IRbacModuleSubject;
    shouldReplySocialModuleProfile: ISocialModuleProfile;
    socialModuleChat: ISocialModuleChat;
    socialModuleMessage: ISocialModuleMessage;
    socialModuleThreadId?: string;
    messageFromSocialModuleProfile: ISocialModuleProfile | null;
  }) {
    const telegramCommand = this.findTelegramCommandDefinition({
      description: props.socialModuleMessage.description,
    });

    if (
      telegramCommand?.definition.target === "telegram-bot" &&
      telegramCommand.definition.handleMessage
    ) {
      return telegramCommand.definition.handleMessage({
        ...props,
        command: telegramCommand.parsedCommand.command,
        args: telegramCommand.parsedCommand.args,
      });
    }

    return this.telegramBotReplyMessageCreate({
      ...props,
      data: {
        description: `Caught command ${props.socialModuleMessage.description}`,
        interaction: {
          inline_keyboard: [
            [
              {
                text: "Button 1",
                callback_data: "button_1",
              },
              {
                text: "Button 2",
                callback_data: "button_2",
              },
            ],
          ],
        },
      },
    });
  }

  protected parseTelegramBotCommand(props: { description?: string | null }) {
    const description = props.description?.trim();

    if (!description?.startsWith("/")) {
      return;
    }

    const rawCommand = description.split(/\s+/)[0] || "";
    const command = rawCommand.split("@")[0];
    const args = description.slice(rawCommand.length).trim();

    if (!command) {
      return;
    }

    return {
      command,
      args,
    };
  }

  protected async signRbacModuleSubjectJwt(props: {
    rbacModuleSubject: IRbacModuleSubject;
  }) {
    const token = telegramCommandSender(props.rbacModuleSubject.id);
    if (token) return token;
    if (!RBAC_JWT_SECRET) {
      throw new Error("Configuration error. RBAC_JWT_SECRET not set");
    }

    if (!RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS) {
      throw new Error(
        "Configuration error. RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS not set",
      );
    }

    return signJwt(
      {
        subjectId: props.rbacModuleSubject.id,
        type: "access",
        lifetimeInSeconds: RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS,
      },
      RBAC_JWT_SECRET,
    );
  }

  protected async getTelegramThreadCommandSubjectContext(
    props: ITelegramBotReplyContext & {
      socialModuleMessage: ISocialModuleMessage;
    },
  ) {
    const messageFromRbacModuleSubject =
      await this.getMessageFromRbacModuleSubject(props);
    const messageFromRbacModuleSubjectJwt = await this.signRbacModuleSubjectJwt(
      {
        rbacModuleSubject: messageFromRbacModuleSubject,
      },
    );

    return {
      rbacModuleSubject: messageFromRbacModuleSubject,
      jwtToken: messageFromRbacModuleSubjectJwt,
    };
  }

  protected async telegramAssistantConversationEnter(
    props: ITelegramCommandMessageContext,
  ) {
    const context = await this.getTelegramAssistantConversationContext(props);

    return this.getTelegramAssistantConversation().enter(
      context,
      this.getTelegramAssistantConversationTransport(props),
    );
  }

  protected async telegramAssistantConversationExit(
    props: ITelegramCommandMessageContext,
  ) {
    const context = await this.getTelegramAssistantConversationContext(props);

    return this.getTelegramAssistantConversation().terminate(
      context,
      this.getTelegramAssistantConversationTransport(props),
    );
  }

  protected getTelegramAssistantConversation() {
    return new TelegramAssistantConversation(this.telegramConversationRuntime);
  }

  protected async resolveTelegramConversationKey(
    props: ITelegramConversationSourceContext,
  ): Promise<ITelegramConversationKey | undefined> {
    if (!RBAC_SECRET_KEY || !props.messageFromSocialModuleProfile?.id) {
      return;
    }

    const threadId = await this.resolveThreadIdForReplyContext({
      ...props,
      secretKey: RBAC_SECRET_KEY,
    });

    return {
      chatId: props.socialModuleChat.id,
      threadId,
      senderProfileId: props.messageFromSocialModuleProfile.id,
    };
  }

  protected async getTelegramAssistantConversationContext(
    props: ITelegramBotReplyContext & {
      telegramConversationKey?: ITelegramConversationKey;
    },
  ): Promise<ITelegramAssistantConversationContext> {
    if (!props.messageFromSocialModuleProfile?.id) {
      throw new Error(
        "Validation error. Telegram conversation sender profile is missing",
      );
    }

    const key =
      props.telegramConversationKey ||
      (await this.resolveTelegramConversationKey(props));

    if (!key) {
      throw new Error(
        "Validation error. Telegram conversation key cannot be resolved",
      );
    }

    const requesterSubject = await this.getMessageFromRbacModuleSubject(props);
    const requesterJwtToken = await this.signRbacModuleSubjectJwt({
      rbacModuleSubject: requesterSubject,
    });

    return {
      key,
      requesterSubject,
      requesterProfileId: props.messageFromSocialModuleProfile.id,
      socialModuleChatId: props.socialModuleChat.id,
      requesterJwtToken,
    };
  }

  protected getTelegramAssistantConversationTransport(
    props: ITelegramBotReplyContext,
  ): ITelegramAssistantConversationTransport {
    return {
      create: ({ presentationMediaUrl: _presentationMediaUrl, ...data }) =>
        this.telegramBotReplyMessageCreate({ ...props, data }),
      update: (
        socialModuleMessageId,
        { presentationMediaUrl: _presentationMediaUrl, ...data },
      ) =>
        rbacModuleSubjectApi.socialModuleProfileFindByIdChatFindByIdMessageUpdate(
          {
            id: props.rbacModuleSubject.id,
            socialModuleProfileId: props.shouldReplySocialModuleProfile.id,
            socialModuleChatId: props.socialModuleChat.id,
            socialModuleMessageId,
            data,
            options: {
              headers: { Authorization: `Bearer ${props.jwtToken}` },
            },
          },
        ),
      resolveProfileAvatar: (profileId) =>
        this.resolveTelegramAssistantProfileAvatar(profileId),
      resolveEditorFile: (message) =>
        this.resolveTelegramAssistantEditorFile(message),
    };
  }

  protected async resolveTelegramAssistantProfileAvatar(profileId: string) {
    const relations =
      await this.modules.social.profilesToFileStorageModuleFiles.find({
        params: {
          filters: {
            and: [{ column: "profileId", method: "eq", value: profileId }],
          },
          orderBy: {
            and: [
              { column: "orderIndex", method: "desc" },
              { column: "updatedAt", method: "desc" },
              { column: "createdAt", method: "desc" },
            ],
          },
          limit: 1,
        },
      });
    const relation = relations?.[0];
    let file;
    if (relation?.fileStorageModuleFileId) {
      file = await this.modules.fileStorage.file.findById({
        id: relation.fileStorageModuleFileId,
      });
    } else {
      file = undefined;
    }
    let isDefault =
      file?.variant === defaultSocialModulePersonalAssistantVariant;

    if (!this.isTelegramAssistantAvatarImage(file)) {
      const defaultFiles = await this.modules.fileStorage.file.find({
        params: {
          filters: {
            and: [
              {
                column: "variant",
                method: "eq",
                value: defaultSocialModulePersonalAssistantVariant,
              },
            ],
          },
          orderBy: {
            and: [
              { column: "updatedAt", method: "desc" },
              { column: "createdAt", method: "desc" },
            ],
          },
          limit: 1,
        },
      });
      file = defaultFiles?.[0];
      isDefault = true;
    }

    if (!this.isTelegramAssistantAvatarImage(file)) {
      return;
    }

    const url = /^https?:\/\//.test(String(file.file))
      ? String(file.file)
      : `${NEXT_PUBLIC_API_SERVICE_URL}/public${file.file}`;
    const previewFiles = await blobifyFiles({
      files: [
        {
          title: file.title || file.adminTitle || file.id,
          extension:
            file.extension || String(file.file).split(".").pop() || "jpg",
          type: file.mimeType || "image/jpeg",
          url,
        },
      ],
    }).catch(() => []);

    return {
      url,
      alt:
        getLocalizedAlternativeText(file.alt) ?? (file.adminTitle || undefined),
      ...(previewFiles[0] ? { file: previewFiles[0] } : {}),
      isDefault,
    };
  }

  protected isTelegramAssistantAvatarImage(
    file?: Partial<IFileStorageModuleFile> | null,
  ): boolean {
    const extension = String(
      file?.extension || file?.file?.split("?")[0].split(".").pop() || "",
    ).toLowerCase();

    return Boolean(
      file?.file &&
      (String(file?.mimeType || "").startsWith("image/") ||
        ["avif", "gif", "jpeg", "jpg", "png", "svg", "webp"].includes(
          extension,
        )),
    );
  }

  protected async resolveTelegramAssistantEditorFile(
    message: ISocialModuleMessage,
  ) {
    const relations =
      await this.modules.social.messagesToFileStorageModuleFiles.find({
        params: {
          filters: {
            and: [{ column: "messageId", method: "eq", value: message.id }],
          },
          orderBy: {
            and: [{ column: "orderIndex", method: "desc" }],
          },
        },
      });
    const relation = relations?.find(
      (item) => typeof item.fileStorageModuleFileId === "string",
    );

    if (!relation?.fileStorageModuleFileId) {
      return;
    }

    const file = await this.modules.fileStorage.file.findById({
      id: relation.fileStorageModuleFileId,
    });

    if (!file?.file) {
      return;
    }

    const title =
      "title" in file && typeof file.title === "string" && file.title;
    const url = String(file.file).includes("http")
      ? String(file.file)
      : `${NEXT_PUBLIC_API_SERVICE_URL}/public${file.file}`;
    const files = await blobifyFiles({
      files: [
        {
          title: title || file.adminTitle || file.id,
          extension:
            file.extension ||
            String(file.file).split("?")[0].split(".").pop() ||
            "bin",
          type: file.mimeType || "application/octet-stream",
          url,
        },
      ],
    });

    return files[0];
  }

  protected formatTelegramThreadTitle(props: {
    thread: { title?: string | null; variant?: string | null };
    index: number;
  }) {
    const title = props.thread.title?.trim();

    if (title) {
      return title;
    }

    if (props.thread.variant === "default") {
      return "Default thread";
    }

    return `Thread ${props.index + 1}`;
  }

  protected async getCurrentTelegramCommandThread(props: {
    socialModuleChat: ISocialModuleChat;
    socialModuleMessage: ISocialModuleMessage;
    socialModuleThreadId?: string;
  }) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY is missing.");
    }

    const socialModuleThreadId = await this.resolveThreadIdForMessageInChat({
      socialModuleChatId: props.socialModuleChat.id,
      socialModuleMessageId: props.socialModuleMessage.id,
      requestedSocialModuleThreadId: props.socialModuleThreadId,
      secretKey: RBAC_SECRET_KEY,
    });

    const socialModuleThread = await this.modules.social.thread.findById({
      id: socialModuleThreadId,
    });

    if (!socialModuleThread) {
      throw new Error("Not found error. Social module thread not found");
    }

    return socialModuleThread;
  }

  protected async telegramBotThreadCommandReplyMessageCreate(
    props: ITelegramBotReplyContext & {
      socialModuleMessage: ISocialModuleMessage;
      command: string;
      args: string;
    },
  ) {
    try {
      switch (props.command) {
        case "/threads":
          return this.telegramBotThreadsMessageCreate(props);
        case "/thread_new":
          return this.telegramBotThreadCreateMessageCreate(props);
        case "/thread_rename":
          return this.telegramBotThreadRenameMessageCreate(props);
        case "/thread_delete":
          return this.telegramBotThreadDeleteMessageCreate(props);
      }

      return this.telegramBotReplyMessageCreate({
        ...props,
        data: {
          description: `Unsupported thread command: ${props.command}`,
        },
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : String(error || "Unknown");

      return this.telegramBotReplyMessageCreate({
        ...props,
        data: {
          description: `Error: ${message}`,
        },
      });
    }
  }

  protected async telegramBotThreadsMessageCreate(
    props: ITelegramBotReplyContext & {
      socialModuleMessage: ISocialModuleMessage;
    },
  ) {
    const commandSubject =
      await this.getTelegramThreadCommandSubjectContext(props);
    const threads =
      await rbacModuleSubjectApi.socialModuleChatFindByIdThreadFind({
        id: commandSubject.rbacModuleSubject.id,
        socialModuleChatId: props.socialModuleChat.id,
        options: {
          headers: {
            Authorization: "Bearer " + commandSubject.jwtToken,
          },
        },
      });
    const lines = threads.length
      ? threads.map((thread, index) => {
          const title = this.formatTelegramThreadTitle({ thread, index });
          return `${index + 1}. ${title}${thread.sourceSystemId ? ` (${thread.sourceSystemId})` : ""}`;
        })
      : ["No threads found."];

    return this.telegramBotReplyMessageCreate({
      ...props,
      data: {
        description: lines.join("\n"),
      },
    });
  }

  protected async telegramBotThreadCreateMessageCreate(
    props: ITelegramBotReplyContext & {
      socialModuleMessage: ISocialModuleMessage;
      args: string;
    },
  ) {
    const title = props.args.trim();

    if (!title) {
      return this.telegramBotReplyMessageCreate({
        ...props,
        data: {
          description: "Usage: /thread_new Thread title",
        },
      });
    }

    const commandSubject =
      await this.getTelegramThreadCommandSubjectContext(props);
    const request = {
      id: commandSubject.rbacModuleSubject.id,
      socialModuleChatId: props.socialModuleChat.id,
      options: {
        headers: { Authorization: "Bearer " + commandSubject.jwtToken },
      },
    };
    const slug = telegramCreatedThreadSlug();
    const existing =
      slug &&
      (
        await rbacModuleSubjectApi.socialModuleChatFindByIdThreadFind(request)
      ).find((thread) => thread.slug === slug);
    const socialModuleThread =
      existing ||
      (await rbacModuleSubjectApi.socialModuleChatFindByIdThreadCreate({
        ...request,
        data: { title, ...(slug && { slug }) },
      }));

    return this.telegramBotReplyMessageCreate({
      ...props,
      data: {
        description: `Thread created: ${socialModuleThread.title || title}`,
      },
    });
  }

  protected async telegramBotThreadRenameMessageCreate(
    props: ITelegramBotReplyContext & {
      socialModuleMessage: ISocialModuleMessage;
      args: string;
    },
  ) {
    const title = props.args.trim();

    if (!title) {
      return this.telegramBotReplyMessageCreate({
        ...props,
        data: {
          description: "Usage: /thread_rename New thread title",
        },
      });
    }

    const socialModuleThread = await this.getCurrentTelegramCommandThread({
      socialModuleChat: props.socialModuleChat,
      socialModuleMessage: props.socialModuleMessage,
      socialModuleThreadId: props.socialModuleThreadId,
    });

    if (socialModuleThread.variant === "default") {
      return this.telegramBotReplyMessageCreate({
        ...props,
        data: {
          description: "Run /thread_rename inside a Telegram topic.",
        },
      });
    }

    const commandSubject =
      await this.getTelegramThreadCommandSubjectContext(props);
    const updatedSocialModuleThread =
      await rbacModuleSubjectApi.socialModuleChatFindByIdThreadUpdate({
        id: commandSubject.rbacModuleSubject.id,
        socialModuleChatId: props.socialModuleChat.id,
        socialModuleThreadId: socialModuleThread.id,
        data: {
          title,
        },
        options: {
          headers: {
            Authorization: "Bearer " + commandSubject.jwtToken,
          },
        },
      });

    return this.telegramBotReplyMessageCreate({
      ...props,
      data: {
        description: `Thread renamed: ${
          updatedSocialModuleThread.title || title
        }`,
      },
    });
  }

  protected async telegramBotThreadDeleteMessageCreate(
    props: ITelegramBotReplyContext & {
      socialModuleMessage: ISocialModuleMessage;
      args: string;
    },
  ) {
    const confirmation = props.args.trim().toLowerCase();

    if (confirmation !== "confirm") {
      return this.telegramBotReplyMessageCreate({
        ...props,
        data: {
          description: "Usage: /thread_delete confirm",
        },
      });
    }

    const socialModuleThread = await this.getCurrentTelegramCommandThread({
      socialModuleChat: props.socialModuleChat,
      socialModuleMessage: props.socialModuleMessage,
      socialModuleThreadId: props.socialModuleThreadId,
    });

    if (socialModuleThread.variant === "default") {
      return this.telegramBotReplyMessageCreate({
        ...props,
        data: {
          description:
            "Default thread cannot be deleted from Telegram. Use SPS UI or open a concrete topic.",
        },
      });
    }

    const commandSubject =
      await this.getTelegramThreadCommandSubjectContext(props);

    await this.telegramBotReplyMessageCreate({
      ...props,
      data: {
        description: `Deleting thread: ${
          socialModuleThread.title || "Untitled thread"
        }`,
      },
    });

    return rbacModuleSubjectApi.socialModuleChatFindByIdThreadDelete({
      id: commandSubject.rbacModuleSubject.id,
      socialModuleChatId: props.socialModuleChat.id,
      socialModuleThreadId: socialModuleThread.id,
      options: {
        headers: {
          Authorization: "Bearer " + commandSubject.jwtToken,
        },
      },
    });
  }

  protected async telegramBotReplyMessageCreate(
    props: ITelegramBotReplyContext & {
      data: ISocialModuleTelegramMessageData;
    },
  ) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY is missing.");
    }

    const socialModuleThreadId = await this.resolveThreadIdForReplyContext({
      ...props,
      secretKey: RBAC_SECRET_KEY,
    });

    const sourceSystemId = telegramReplySource();
    return rbacModuleSubjectApi.socialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageCreate(
      {
        id: props.rbacModuleSubject.id,
        socialModuleProfileId: props.shouldReplySocialModuleProfile.id,
        socialModuleChatId: props.socialModuleChat.id,
        socialModuleThreadId,
        data: this.withSystemMessageMetadata({
          data: { ...props.data, ...(sourceSystemId && { sourceSystemId }) },
          source: "agent.telegram.system-reply",
        }),
        options: {
          headers: {
            Authorization: "Bearer " + props.jwtToken,
          },
        },
      },
    );
  }

  protected withSystemMessageMetadata<TData extends object>(props: {
    data: TData & { metadata?: Record<string, unknown> };
    source: string;
  }) {
    return {
      ...props.data,
      metadata: withSocialMessageSystemMetadata({
        metadata: props.data.metadata,
        source: props.source,
      }),
    };
  }

  protected async markTelegramSystemMessage(props: {
    socialModuleMessage: ISocialModuleMessage;
    source: string;
  }) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY not set");
    }

    if (
      isSocialMessageExcludedFromOpenRouter(props.socialModuleMessage.metadata)
    ) {
      return props.socialModuleMessage;
    }

    const metadata = withSocialMessageSystemMetadata({
      metadata: props.socialModuleMessage.metadata,
      source: props.source,
    });
    const updatedMessage = await socialModuleMessageApi.update({
      id: props.socialModuleMessage.id,
      data: {
        metadata,
      },
      options: {
        headers: {
          "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
        },
      },
    });

    props.socialModuleMessage.metadata = metadata;

    return updatedMessage;
  }

  protected async resolveThreadIdForReplyContext(
    props: ITelegramConversationSourceContext & {
      secretKey: string;
    },
  ) {
    if ("socialModuleMessage" in props) {
      return this.resolveThreadIdForMessageInChat({
        socialModuleChatId: props.socialModuleChat.id,
        socialModuleMessageId: props.socialModuleMessage.id,
        requestedSocialModuleThreadId: props.socialModuleThreadId,
        secretKey: props.secretKey,
      });
    }

    if (!props.socialModuleThreadId)
      throw new Error("Not Found error. Telegram button thread is unavailable");
    return props.socialModuleThreadId;
  }

  async appliedTelegramButton(scope: ITelegramButtonScope, actionId: string) {
    if (!scope.value.startsWith(`${TELEGRAM_ASSISTANT_CALLBACK_PREFIX}:`))
      return false;
    const state = await this.telegramConversationRuntime?.get({
      chatId: scope.chatId,
      threadId: scope.threadId,
      senderProfileId: scope.profileId,
    });
    return state?.appliedButtonActionId === actionId;
  }

  async acceptsTelegramButton(scope: ITelegramButtonScope) {
    const { value } = scope;
    if (value.startsWith("command_"))
      return this.getTelegramCommandDefinitions().some(
        (definition) =>
          definition.enabled !== false &&
          definition.target === "telegram-bot" &&
          definition.handleCallbackQuery &&
          value === "command_" + definition.command.slice(1),
      );
    const callback = this.telegramConversationRuntime?.decodeCallback(value);
    if (!callback) return false;
    const state = await this.telegramConversationRuntime.get({
      chatId: scope.chatId,
      threadId: scope.threadId,
      senderProfileId: scope.profileId,
    });
    return Boolean(
      state &&
      state.presentationMessageId === scope.messageId &&
      state.nonce === callback.nonce &&
      state.revision === callback.revision,
    );
  }

  async telegramBotCallbackQueryHandler(props: {
    jwtToken: string;
    rbacModuleSubject: IRbacModuleSubject;
    shouldReplySocialModuleProfile: ISocialModuleProfile;
    socialModuleChat: ISocialModuleChat;
    socialModuleAction: ISocialModuleAction;
    messageFromSocialModuleProfile: ISocialModuleProfile | null;
  }) {
    const value = props.socialModuleAction.payload?.input?.value;
    if (typeof value !== "string")
      throw new Error("Validation error. Unknown Telegram button");
    if (value.startsWith(`${TELEGRAM_ASSISTANT_CALLBACK_PREFIX}:`)) {
      const context = await this.getTelegramAssistantConversationContext(props);
      return this.getTelegramAssistantConversation().handleCallback(
        context,
        value,
        this.getTelegramAssistantConversationTransport(props),
        props.socialModuleAction.id,
      );
    }
    const command = this.getTelegramCommandDefinitions().find(
      (definition) =>
        definition.enabled !== false &&
        definition.target === "telegram-bot" &&
        value === "command_" + definition.command.slice(1),
    );
    if (!command?.handleCallbackQuery)
      throw new Error("Validation error. Unknown Telegram button");
    return command.handleCallbackQuery({ ...props, command: command.command });
  }

  private async telegramReceipt(
    chatId: string,
    account: string,
    messageId: string,
    sourceSystemId?: string | null,
  ) {
    const notifications = this.modules.notification.notification;
    const receipt = await notifications.findById({ id: messageId });
    if (receipt)
      return receipt.reciever === account &&
        receipt.data?.socialModule?.placement?.chatId === chatId
        ? receipt
        : undefined;
    // Outgoing notifications created before the message-keyed queue used separate IDs.
    if (!sourceSystemId || !/^[1-9]\d*$/.test(sourceSystemId)) return;
    const [existing] = await notifications.find({
      params: {
        filters: {
          and: [
            { column: "reciever", method: "eq", value: account },
            { column: "sourceSystemId", method: "eq", value: sourceSystemId },
          ],
        },
      },
    });
    return existing?.data?.socialModule?.message?.id === messageId
      ? existing
      : undefined;
  }

  async notificationMessageUpdate(props: {
    socialModuleChat: ISocialModuleChat;
    socialModuleMessage: ISocialModuleMessage;
  }) {
    const { socialModuleChat: chat } = props;
    if (chat.variant !== "telegram" || !chat.sourceSystemId) return;
    const message = await this.modules.social.message.findById({
      id: props.socialModuleMessage.id,
    });
    if (
      !message?.description ||
      message.variant === "customer-work" ||
      message.workReplyKey
    )
      return;
    const receipt = await this.telegramReceipt(
      chat.id,
      chat.sourceSystemId,
      message.id,
      message.sourceSystemId,
    );
    if (!receipt) return;
    const threadId =
      receipt.data?.socialModule?.placement?.threadId ??
      receipt.data?.socialModule?.thread?.id;
    const placements = await this.modules.social.threadsToMessages.find({
      params: {
        filters: {
          and: [{ column: "messageId", method: "eq", value: message.id }],
        },
      },
    });
    if (placements.length !== 1 || placements[0].threadId !== threadId) return;
    if (!RBAC_SECRET_KEY)
      throw new Error("Configuration error. RBAC_SECRET_KEY not set");
    try {
      await notificationModuleNotificationApi.update({
        id: receipt.id,
        data: {
          data: {
            ...receipt.data,
            socialModule: {
              ...receipt.data?.socialModule,
              message: {
                ...receipt.data?.socialModule?.message,
                description: message.description,
                interaction: message.interaction,
              },
            },
          },
        },
        options: { headers: { "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY } },
      });
    } catch (error) {
      if (!(
        error instanceof Error &&
        error.message.includes("message is not modified")
      ))
        throw error;
    }
  }

  async notificationMessageDelete(props: {
    chatId: string;
    chatSourceSystemId: string;
    messageId: string;
    messageSourceSystemId?: string | null;
  }) {
    const receipt = await this.telegramReceipt(
      props.chatId,
      props.chatSourceSystemId,
      props.messageId,
      props.messageSourceSystemId,
    );
    if (!receipt) return;
    if (!RBAC_SECRET_KEY)
      throw new Error("Configuration error. RBAC_SECRET_KEY not set");
    await notificationModuleNotificationApi.delete({
      id: receipt.id,
      options: { headers: { "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY } },
    });
  }

  async telegramBotWelcomeMessageCreate(props: {
    jwtToken: string;
    rbacModuleSubject: IRbacModuleSubject;
    shouldReplySocialModuleProfile: ISocialModuleProfile;
    socialModuleChat: ISocialModuleChat;
    socialModuleMessage: ISocialModuleMessage;
    socialModuleThreadId?: string;
    messageFromSocialModuleProfile: ISocialModuleProfile | null;
  }) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY is missing.");
    }

    const generateTemplateSocilaModuleMessageAttachmentStartFiles =
      await this.modules.fileStorage.file.find({
        params: {
          filters: {
            and: [
              {
                column: "variant",
                method: "eq",
                value:
                  "generate-template-social-module-message-attachment-start",
              },
            ],
          },
        },
      });

    const data = {
      description: "Welcome to the club, Buddy!",
    };

    if (generateTemplateSocilaModuleMessageAttachmentStartFiles?.length) {
      data["files"] = await blobifyFiles({
        files: generateTemplateSocilaModuleMessageAttachmentStartFiles.map(
          (generateTemplateSocilaModuleMessageAttachmentStartFile) => {
            return {
              ...generateTemplateSocilaModuleMessageAttachmentStartFile,
              title: generateTemplateSocilaModuleMessageAttachmentStartFile.id,
              type:
                generateTemplateSocilaModuleMessageAttachmentStartFile.mimeType ??
                "",
              extension:
                generateTemplateSocilaModuleMessageAttachmentStartFile.extension ??
                "",
              url: generateTemplateSocilaModuleMessageAttachmentStartFile.file.includes(
                "https",
              )
                ? generateTemplateSocilaModuleMessageAttachmentStartFile.file
                : `${NEXT_PUBLIC_API_SERVICE_URL}/public${generateTemplateSocilaModuleMessageAttachmentStartFile.file}`,
            };
          },
        ),
      });
    }

    await this.telegramBotReplyMessageCreate({
      ...props,
      data,
    });
  }

  async telegramBotWelcomeMessageWithKeyboardCreate(props: {
    jwtToken: string;
    rbacModuleSubject: IRbacModuleSubject;
    shouldReplySocialModuleProfile: ISocialModuleProfile;
    socialModuleChat: ISocialModuleChat;
    socialModuleMessage: ISocialModuleMessage;
    socialModuleThreadId?: string;
    messageFromSocialModuleProfile: ISocialModuleProfile | null;
  }) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY is missing.");
    }

    const data = {
      description: "Here is our menu, select what you want.",
      interaction: {
        inline_keyboard: [
          [
            {
              text: "Help",
              callback_data: "command_help",
            },
          ],
          [
            {
              text: "Invite friends",
              callback_data: "command_referral",
            },
          ],
        ],
      },
    };

    return this.telegramBotReplyMessageCreate({
      ...props,
      data,
    });
  }

  async telegramBotEcommerceModuleProductFindById(props: {
    jwtToken: string;
    rbacModuleSubject: IRbacModuleSubject;
    shouldReplySocialModuleProfile: ISocialModuleProfile;
    socialModuleChat: ISocialModuleChat;
    socialModuleAction: ISocialModuleAction;
    messageFromSocialModuleProfile: ISocialModuleProfile | null;
    ecommerceModuleProductId: IEcommerceModuleProduct["id"];
  }) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY is missing.");
    }

    if (!props.ecommerceModuleProductId) {
      return this.telegramBotReplyMessageCreate({
        ...props,
        data: {
          description: "'ecommerceModuleProductId' not passed.",
        },
      });
    }

    const extendedEcommerceModuleProduct =
      await this.extendedEcommerceModuleProduct({
        id: props.ecommerceModuleProductId,
      });

    if (!extendedEcommerceModuleProduct) {
      return this.telegramBotReplyMessageCreate({
        ...props,
        data: {
          description: "'extendedEcommerceModuleProduct' not found.",
        },
      });
    }

    const data: ISocialModuleTelegramMessageData = {
      description: `*${extendedEcommerceModuleProduct.title?.ru ?? extendedEcommerceModuleProduct.title?.en ?? extendedEcommerceModuleProduct.id}*\n${
        extendedEcommerceModuleProduct.shortDescription?.ru ??
        extendedEcommerceModuleProduct.shortDescription?.en ??
        ""
      }`,
    };

    if (
      extendedEcommerceModuleProduct?.["productsToFileStorageModuleFiles"]
        ?.length
    ) {
      data["files"] = await blobifyFiles({
        files: extendedEcommerceModuleProduct?.[
          "productsToFileStorageModuleFiles"
        ].map((productToFileStorageModuleFile) => {
          return {
            ...productToFileStorageModuleFile.fileStorageModuleFile,
            title: productToFileStorageModuleFile.fileStorageModuleFile.id,
            type:
              productToFileStorageModuleFile.fileStorageModuleFile.mimeType ??
              "",
            extension:
              productToFileStorageModuleFile.fileStorageModuleFile.extension ??
              "",
            url: productToFileStorageModuleFile.fileStorageModuleFile.file.includes(
              "https",
            )
              ? productToFileStorageModuleFile.fileStorageModuleFile.file
              : `${NEXT_PUBLIC_API_SERVICE_URL}/public${productToFileStorageModuleFile.fileStorageModuleFile.file}`,
          };
        }),
      });
    }

    console.log("🚀 ~ telegramBotCallbackQueryHandler ~ data:", data);

    await this.telegramBotReplyMessageCreate({
      ...props,
      data,
    });

    const messageWithCTA: ISocialModuleTelegramMessageData = {
      description:
        this.statusMessages.ecommerceModuleOrderPayButtonDescription.ru,
    };

    const telegramStarBillingModuleCurrencies =
      await this.modules.billing.currency.find({
        params: {
          filters: {
            and: [
              {
                column: "slug",
                method: "eq",
                value: "telegram-star",
              },
            ],
          },
        },
      });

    const productPrice = extendedEcommerceModuleProduct.productsToAttributes
      .filter((productToAttribute) => {
        return productToAttribute.attribute.attributeKeysToAttributes.filter(
          (attributeKeyToAttribute) => {
            return attributeKeyToAttribute.attributeKey?.type === "price";
          },
        ).length;
      })
      .filter((productToAttribute) => {
        return productToAttribute.attribute.attributesToBillingModuleCurrencies.find(
          (attributeToBillingModuleCurrency) => {
            return (
              attributeToBillingModuleCurrency.billingModuleCurrencyId ===
              telegramStarBillingModuleCurrencies?.[0].id
            );
          },
        );
      })?.[0];

    messageWithCTA.interaction = {
      inline_keyboard: [
        [
          {
            text: `Оформить подписку за ${productPrice ? productPrice.attribute.number : ""}${productPrice ? `\ ${productPrice.attribute.attributesToBillingModuleCurrencies?.[0].billingModuleCurrency?.symbol}` : ""}`,
            callback_data:
              "checkout_ec_me_pt_" + extendedEcommerceModuleProduct.id,
          },
        ],
      ],
    };

    await new Promise((resolve) => {
      setTimeout(() => {
        resolve("");
      }, 2000);
    });

    return await this.telegramBotReplyMessageCreate({
      ...props,
      data: messageWithCTA,
    });
  }

  async telegramBotEcommerceModuleProductFindByIdCheckout(props: {
    jwtToken: string;
    rbacModuleSubject: IRbacModuleSubject;
    shouldReplySocialModuleProfile: ISocialModuleProfile;
    socialModuleChat: ISocialModuleChat;
    socialModuleAction: ISocialModuleAction;
    messageFromSocialModuleProfile: ISocialModuleProfile | null;
    ecommerceModuleProductId: IEcommerceModuleProduct["id"];
  }) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY is missing.");
    }

    const extendedEcommerceModuleProduct =
      await this.extendedEcommerceModuleProduct({
        id: props.ecommerceModuleProductId,
      });

    const messageFromSubject =
      await this.getMessageFromRbacModuleSubject(props);

    const telegramStarBillingModuleCurrencies =
      await this.modules.billing.currency.find({
        params: {
          filters: {
            and: [
              {
                column: "slug",
                method: "eq",
                value: "telegram-star",
              },
            ],
          },
        },
      });

    if (!telegramStarBillingModuleCurrencies?.length) {
      throw new Error(
        "Not found error. 'telegramStarBillingModuleCurrencies' not found",
      );
    }

    const messageFromSubjectJwt = await this.signRbacModuleSubjectJwt({
      rbacModuleSubject: messageFromSubject,
    });

    try {
      await rbacModuleSubjectApi.ecommerceModuleProductCheckout({
        id: messageFromSubject.id,
        productId: extendedEcommerceModuleProduct.id,
        data: {
          requestId: `telegram-checkout:${props.socialModuleAction.id}`,
          provider: "telegram-star",
          billingModule: {
            currency: telegramStarBillingModuleCurrencies[0],
          },
          account: props.socialModuleChat.sourceSystemId,
        },
        options: {
          headers: {
            Authorization: "Bearer " + messageFromSubjectJwt,
          },
        },
      });
    } catch (error) {
      if (this.isActiveSubscriptionProductsCheckoutError(error)) {
        await this.telegramBotReplyMessageCreate({
          ...props,
          data: {
            description:
              this.activeSubscriptionProductsCheckoutTelegramMessage(),
          },
        });

        return;
      }

      throw error;
    }
  }

  async telegramBotReferralMessageWithKeyboardCreate(
    props:
      | {
          jwtToken: string;
          rbacModuleSubject: IRbacModuleSubject;
          shouldReplySocialModuleProfile: ISocialModuleProfile;
          socialModuleChat: ISocialModuleChat;
          socialModuleMessage: ISocialModuleMessage;
          messageFromSocialModuleProfile: ISocialModuleProfile | null;
        }
      | {
          jwtToken: string;
          rbacModuleSubject: IRbacModuleSubject;
          shouldReplySocialModuleProfile: ISocialModuleProfile;
          socialModuleChat: ISocialModuleChat;
          socialModuleAction: ISocialModuleAction;
          messageFromSocialModuleProfile: ISocialModuleProfile | null;
        },
  ) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY is missing.");
    }

    if (!TELEGRAM_SERVICE_BOT_USERNAME) {
      throw new Error(
        "Configuration error. TELEGRAM_SERVICE_BOT_USERNAME is missing.",
      );
    }

    if (!props.messageFromSocialModuleProfile?.id) {
      return this.telegramBotReplyMessageCreate({
        ...props,
        data: {
          description:
            "Can't create referral link, because `props.messageFromSocialModuleProfile` is empty.",
        },
      });
    }

    const data = {
      description: "Share your referral link to invite someone to this bot.",
      interaction: {
        inline_keyboard: [
          [
            {
              text: "Referral link",
              copy_text: {
                text: `https://t.me/${TELEGRAM_SERVICE_BOT_USERNAME}?start=${props.messageFromSocialModuleProfile.id}`,
              },
            },
          ],
        ],
      },
    };

    return this.telegramBotReplyMessageCreate({
      ...props,
      data,
    });
  }

  async telegramBotHelpMessageWithKeyboardCreate(
    props:
      | {
          jwtToken: string;
          rbacModuleSubject: IRbacModuleSubject;
          shouldReplySocialModuleProfile: ISocialModuleProfile;
          socialModuleChat: ISocialModuleChat;
          socialModuleMessage: ISocialModuleMessage;
          messageFromSocialModuleProfile: ISocialModuleProfile | null;
        }
      | {
          jwtToken: string;
          rbacModuleSubject: IRbacModuleSubject;
          shouldReplySocialModuleProfile: ISocialModuleProfile;
          socialModuleChat: ISocialModuleChat;
          socialModuleAction: ISocialModuleAction;
          messageFromSocialModuleProfile: ISocialModuleProfile | null;
        },
  ) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY is missing.");
    }

    const data = {
      description:
        "I am Telegram bot, that can help you with any kind of text questions with the help of AI.\nIf you have a question, just write it to the chat and I will choose the most relevant AI model for answer.\n\nIf you have troubles with Telegram Bot, just write to Support Manager and describle the situation. **DO NOT delete autogenerated message** during first wite to Support Manager. That message will help us to understand what profile in our system you have.",
      interaction: {
        inline_keyboard: [
          [
            {
              text: "Contact with Support Manager",
              url: `https://t.me/rogwild?text=Hello! I have social-module id: ${props.messageFromSocialModuleProfile?.id}`,
            },
          ],
        ],
      },
    };

    return this.telegramBotReplyMessageCreate({
      ...props,
      data,
    });
  }

  async telegramSubscriptionNotice(props: {
    jwtToken: string;
    rbacModuleSubject: IRbacModuleSubject;
    shouldReplySocialModuleProfile: ISocialModuleProfile;
    socialModuleChat: ISocialModuleChat;
    socialModuleMessage: ISocialModuleMessage;
    socialModuleThreadId?: string;
    messageFromSocialModuleProfile: ISocialModuleProfile | null;
  }) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY is missing.");
    }

    const secretKey = RBAC_SECRET_KEY;

    const telegramRequiredSubscriptionChannel =
      this.getTelegramRequiredSubscriptionChannelConfiguration();

    if (
      props.socialModuleChat.variant === "telegram" &&
      telegramRequiredSubscriptionChannel.isPartiallyConfigured
    ) {
      throw new Error(
        "Configuration error. Telegram required subscription channel information is incomplete. Set TELEGRAM_SERVICE_REQUIRED_SUBSCRIPTION_CHANNEL_ID, TELEGRAM_SERVICE_REQUIRED_SUBSCRIPTION_CHANNEL_NAME, and TELEGRAM_SERVICE_REQUIRED_SUBSCRIPTION_CHANNEL_LINK together, or omit all three to disable subscription enforcement.",
      );
    }

    if (
      props.socialModuleMessage.variant === "customer-work" ||
      isSocialMessageExcludedFromOpenRouter(
        props.socialModuleMessage.metadata,
      ) ||
      !props.socialModuleMessage.description?.trim()
    ) {
      return;
    }

    if (
      props.socialModuleChat.variant !== "telegram" ||
      !telegramRequiredSubscriptionChannel.isConfigured
    )
      return;
    const socialModuleThreadId = await this.resolveThreadIdForMessageInChat({
      socialModuleChatId: props.socialModuleChat.id,
      socialModuleMessageId: props.socialModuleMessage.id,
      requestedSocialModuleThreadId: props.socialModuleThreadId,
      secretKey,
    });

    if (!socialModuleThreadId) {
      throw new Error(
        "Validation error. Failed to resolve social module thread",
      );
    }

    const sender = await this.getMessageFromRbacModuleSubject(props);
    if (
      props.socialModuleChat.variant === "telegram" &&
      telegramRequiredSubscriptionChannel.isConfigured &&
      (await this.telegramSubscriptionMissing(sender.id))
    ) {
      const sourceSystemId = telegramReplySource();
      return await rbacModuleSubjectApi.socialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageCreate(
        {
          id: props.rbacModuleSubject.id,
          socialModuleProfileId: props.shouldReplySocialModuleProfile.id,
          socialModuleChatId: props.socialModuleChat.id,
          socialModuleThreadId,
          data: this.withSystemMessageMetadata({
            source: "agent.openrouter.status",
            data: {
              ...(sourceSystemId && { sourceSystemId }),
              description:
                `${this.statusMessages.openRouterRequiredTelegamChannelSubscriptionError.ru}\n\n` +
                `[${telegramRequiredSubscriptionChannel.name}](${telegramRequiredSubscriptionChannel.link})`,
              interaction: {
                inline_keyboard: [
                  [
                    {
                      text: telegramRequiredSubscriptionChannel.name,
                      url: telegramRequiredSubscriptionChannel.link,
                    },
                  ],
                ],
              },
            },
          }),
          options: {
            headers: {
              Authorization: "Bearer " + props.jwtToken,
            },
          },
        },
      );
    }

    return;
  }

  async resolveThreadIdForMessageInChat(props: {
    socialModuleChatId: string;
    socialModuleMessageId: string;
    requestedSocialModuleThreadId?: string;
    secretKey: string;
  }): Promise<string> {
    const socialModuleChatsToThreads =
      await this.modules.social.chatsToThreads.find({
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
      });

    const chatThreadIds: string[] = Array.from(
      new Set(
        socialModuleChatsToThreads
          ?.map((socialModuleChatToThread) => {
            return socialModuleChatToThread.threadId;
          })
          .filter((threadId): threadId is string => Boolean(threadId)) || [],
      ),
    );
    const chatThreadIdsSet = new Set(chatThreadIds);

    if (
      props.requestedSocialModuleThreadId &&
      !chatThreadIdsSet.has(props.requestedSocialModuleThreadId)
    ) {
      throw new Error(
        "Validation error. Requested thread is not linked to the requested chat",
      );
    }

    const socialModuleThreadsToMessages =
      await this.modules.social.threadsToMessages.find({
        params: {
          filters: {
            and: [
              {
                column: "messageId",
                method: "eq",
                value: props.socialModuleMessageId,
              },
            ],
          },
        },
      });

    const messageThreadIds: string[] = Array.from(
      new Set(
        socialModuleThreadsToMessages
          ?.map((socialModuleThreadToMessage) => {
            return socialModuleThreadToMessage.threadId;
          })
          .filter((threadId): threadId is string => Boolean(threadId)) || [],
      ),
    );

    const validMessageThreadIds = messageThreadIds.filter((threadId) => {
      return chatThreadIdsSet.has(threadId);
    });

    if (validMessageThreadIds.length > 1) {
      throw new Error(
        "Validation error. Requested message is linked to multiple chat threads",
      );
    }

    if (props.requestedSocialModuleThreadId) {
      if (
        messageThreadIds.length &&
        messageThreadIds.some((threadId) => {
          return threadId !== props.requestedSocialModuleThreadId;
        })
      ) {
        throw new Error(
          "Validation error. Requested message is linked to a different thread",
        );
      }

      if (!messageThreadIds.includes(props.requestedSocialModuleThreadId)) {
        await socialModuleThreadsToMessagesApi.create({
          data: {
            threadId: props.requestedSocialModuleThreadId,
            messageId: props.socialModuleMessageId,
          },
          options: {
            headers: {
              "X-RBAC-SECRET-KEY": props.secretKey,
            },
          },
        });
      }

      return props.requestedSocialModuleThreadId;
    }

    if (validMessageThreadIds.length === 1) {
      return validMessageThreadIds[0];
    }

    if (messageThreadIds.length) {
      throw new Error(
        "Validation error. Requested message thread is not linked to the requested chat",
      );
    }

    return this.normalizeChatThreadsAndMessageLinks({
      socialModuleChatId: props.socialModuleChatId,
      secretKey: props.secretKey,
    });
  }

  async resolveThreadIdBySourceSystemIdInChat(props: {
    socialModuleChatId: string;
    sourceSystemId: string;
    secretKey: string;
  }): Promise<string> {
    await this.normalizeChatThreadsAndMessageLinks({
      socialModuleChatId: props.socialModuleChatId,
      secretKey: props.secretKey,
    });

    const socialModuleChatsToThreads =
      await this.modules.social.chatsToThreads.find({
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
      });

    const threadIds =
      socialModuleChatsToThreads
        ?.map((socialModuleChatToThread) => {
          return socialModuleChatToThread.threadId;
        })
        .filter((threadId): threadId is string => Boolean(threadId)) || [];

    if (!threadIds.length) {
      const defaultThread = await this.ensureDefaultThreadForChat({
        socialModuleChatId: props.socialModuleChatId,
        secretKey: props.secretKey,
      });

      return defaultThread.id;
    }

    const socialModuleThreads = await this.modules.social.thread.find({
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
              value: props.sourceSystemId,
            },
          ],
        },
      },
    });

    if (socialModuleThreads?.length) {
      if (socialModuleThreads.length > 1) {
        throw new Error(
          "Validation error. Requested Telegram topic is linked to multiple SPS threads",
        );
      }

      return socialModuleThreads[0].id;
    }

    const defaultThread = await this.ensureDefaultThreadForChat({
      socialModuleChatId: props.socialModuleChatId,
      secretKey: props.secretKey,
    });

    return defaultThread.id;
  }

  async normalizeChatThreadsAndMessageLinks(props: {
    socialModuleChatId: string;
    secretKey: string;
  }) {
    const socialModuleDefaultThread = await this.ensureDefaultThreadForChat({
      socialModuleChatId: props.socialModuleChatId,
      secretKey: props.secretKey,
    });

    const socialModuleChatsToMessages =
      await this.modules.social.chatsToMessages.find({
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
      });

    if (!socialModuleChatsToMessages?.length) {
      return socialModuleDefaultThread.id;
    }

    const socialModuleMessageIds = Array.from(
      new Set(
        socialModuleChatsToMessages
          .map((socialModuleChatToMessage) => {
            return socialModuleChatToMessage.messageId;
          })
          .filter((messageId): messageId is string => Boolean(messageId)),
      ),
    );

    if (!socialModuleMessageIds.length) {
      return socialModuleDefaultThread.id;
    }

    const socialModuleChatsToThreads =
      await this.modules.social.chatsToThreads.find({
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
      });

    const chatThreadIdsSet = new Set(
      socialModuleChatsToThreads
        ?.map((socialModuleChatToThread) => {
          return socialModuleChatToThread.threadId;
        })
        .filter((threadId): threadId is string => Boolean(threadId)) || [],
    );
    chatThreadIdsSet.add(socialModuleDefaultThread.id);

    const socialModuleThreadsToMessages =
      await this.modules.social.threadsToMessages.find({
        params: {
          filters: {
            and: [
              {
                column: "messageId",
                method: "inArray",
                value: socialModuleMessageIds,
              },
            ],
          },
        },
      });

    const normalizedMessageIds = new Set(
      socialModuleThreadsToMessages
        ?.filter((socialModuleThreadToMessage) => {
          if (!socialModuleThreadToMessage.messageId) {
            return false;
          }

          if (!socialModuleThreadToMessage.threadId) {
            return false;
          }

          return chatThreadIdsSet.has(socialModuleThreadToMessage.threadId);
        })
        .map((socialModuleThreadToMessage) => {
          return socialModuleThreadToMessage.messageId;
        }) || [],
    );

    const notNormalizedMessageIds = socialModuleMessageIds.filter(
      (socialModuleMessageId) => {
        return !normalizedMessageIds.has(socialModuleMessageId);
      },
    );

    for (const socialModuleMessageId of notNormalizedMessageIds) {
      await socialModuleThreadsToMessagesApi.create({
        data: {
          threadId: socialModuleDefaultThread.id,
          messageId: socialModuleMessageId,
        },
        options: {
          headers: {
            "X-RBAC-SECRET-KEY": props.secretKey,
          },
        },
      });
    }

    return socialModuleDefaultThread.id;
  }

  async ensureDefaultThreadForChat(props: {
    socialModuleChatId: string;
    secretKey: string;
  }) {
    const socialModuleChatsToThreads =
      await this.modules.social.chatsToThreads.find({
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
      });

    const threadIds =
      socialModuleChatsToThreads
        ?.map((socialModuleChatToThread) => {
          return socialModuleChatToThread.threadId;
        })
        .filter((threadId): threadId is string => Boolean(threadId)) || [];

    if (threadIds.length) {
      const socialModuleThreads = await this.modules.social.thread.find({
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

      const primarySocialModuleThread =
        selectPrimaryLinkedThread<ISocialModuleThread>({
          socialModuleChatsToThreads: socialModuleChatsToThreads || [],
          socialModuleThreads: socialModuleThreads || [],
        });

      if (primarySocialModuleThread) {
        return primarySocialModuleThread;
      }
    }

    const socialModuleDefaultThread = await socialModuleThreadApi.create({
      data: {
        variant: "default",
      },
      options: {
        headers: {
          "X-RBAC-SECRET-KEY": props.secretKey,
        },
      },
    });

    await socialModuleChatsToThreadsApi.create({
      data: {
        chatId: props.socialModuleChatId,
        threadId: socialModuleDefaultThread.id,
        variant: "default",
      },
      options: {
        headers: {
          "X-RBAC-SECRET-KEY": props.secretKey,
        },
      },
    });

    return socialModuleDefaultThread;
  }

  async extendedEcommerceModuleProduct(props: {
    id: IEcommerceModuleProduct["id"];
  }) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY not set");
    }

    const ecommerceModuleProduct =
      await this.modules.ecommerce.product.findById({
        id: props.id,
      });

    if (!ecommerceModuleProduct) {
      throw new Error("Not found error. 'ecommerceModuleProduct' not found");
    }

    const ecommerceModuleProductsToFileStorageFiles: (IEcommerceModuleProductsToFileStorageFiles & {
      fileStorageModuleFile: IFileStorageModuleFile;
    })[] = [];

    const foundEcommerceModuleProductsToFileStorageFiles =
      await this.modules.ecommerce.productsToFileStorageModuleFiles.find({
        params: {
          filters: {
            and: [
              {
                column: "productId",
                method: "eq",
                value: ecommerceModuleProduct.id,
              },
              {
                column: "variant",
                method: "eq",
                value: "default",
              },
            ],
          },
        },
      });

    if (foundEcommerceModuleProductsToFileStorageFiles?.length) {
      const foundFileStorageModuleFiles =
        await this.modules.fileStorage.file.find({
          params: {
            filters: {
              and: [
                {
                  column: "id",
                  method: "inArray",
                  value: foundEcommerceModuleProductsToFileStorageFiles.map(
                    (foundEcommerceModuleProductsToFileStorageFile) => {
                      return foundEcommerceModuleProductsToFileStorageFile.fileStorageModuleFileId;
                    },
                  ),
                },
              ],
            },
          },
        });
      if (foundFileStorageModuleFiles?.length) {
        foundEcommerceModuleProductsToFileStorageFiles.forEach(
          (foundEcommerceModuleProductsToFileStorageFile) => {
            const fileStorageModuleFile = foundFileStorageModuleFiles.find(
              (foundFileStorageModuleFile) => {
                return (
                  foundFileStorageModuleFile.id ===
                  foundEcommerceModuleProductsToFileStorageFile.fileStorageModuleFileId
                );
              },
            );
            if (!fileStorageModuleFile) {
              return;
            }

            ecommerceModuleProductsToFileStorageFiles.push({
              ...foundEcommerceModuleProductsToFileStorageFile,
              fileStorageModuleFile,
            });
          },
        );
      }
    }

    const ecommerceModuleProdctsToAttributes =
      await this.modules.ecommerce.productsToAttributes.find({
        params: {
          filters: {
            and: [
              {
                column: "productId",
                method: "eq",
                value: ecommerceModuleProduct.id,
              },
            ],
          },
        },
      });

    if (!ecommerceModuleProdctsToAttributes?.length) {
      throw new Error(
        "Not found error. 'ecommerceModuleProdctsToAttributes' not found",
      );
    }

    const ecommerceModuleAttributes =
      await this.modules.ecommerce.attribute.find({
        params: {
          filters: {
            and: [
              {
                column: "id",
                method: "inArray",
                value: ecommerceModuleProdctsToAttributes.map(
                  (productToAttribute) => {
                    return productToAttribute.attributeId;
                  },
                ),
              },
            ],
          },
        },
      });

    if (!ecommerceModuleAttributes?.length) {
      throw new Error("Not found error. 'ecommerceModuleAttributes' not found");
    }

    const ecommerceModuleAttributeKeysToAttributes =
      await this.modules.ecommerce.attributeKeysToAttributes.find({
        params: {
          filters: {
            and: [
              {
                column: "attributeId",
                method: "inArray",
                value: ecommerceModuleAttributes.map(
                  (ecommerceModuleAttribute) => {
                    return ecommerceModuleAttribute.id;
                  },
                ),
              },
            ],
          },
        },
      });

    if (!ecommerceModuleAttributeKeysToAttributes?.length) {
      throw new Error(
        "Not found error. 'ecommerceModuleAttributeKeysToAttributes' not found",
      );
    }

    const ecommerceModuleAttributeKeys =
      await this.modules.ecommerce.attributeKey.find({
        params: {
          filters: {
            and: [
              {
                column: "id",
                method: "inArray",
                value: ecommerceModuleAttributeKeysToAttributes.map(
                  (ecommerceModuleAttributeKeyToAttribute) => {
                    return ecommerceModuleAttributeKeyToAttribute.attributeKeyId;
                  },
                ),
              },
            ],
          },
        },
      });

    if (!ecommerceModuleAttributeKeys?.length) {
      throw new Error(
        "Not found error. 'ecommerceModuleAttributeKeys' not found",
      );
    }

    const ecommerceModuleAttributesToBillingModuleCurrencies =
      await this.modules.ecommerce.attributesToBillingModuleCurrencies.find({
        params: {
          filters: {
            and: [
              {
                column: "attributeId",
                method: "inArray",
                value: ecommerceModuleAttributes.map(
                  (ecommerceModuleAttribute) => {
                    return ecommerceModuleAttribute.id;
                  },
                ),
              },
            ],
          },
        },
      });

    if (!ecommerceModuleAttributesToBillingModuleCurrencies?.length) {
      throw new Error(
        "Not found error. 'ecommerceModuleAttributesToBillingModuleCurrencies' not found",
      );
    }

    const billingModuleCurrencies = await this.modules.billing.currency.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: ecommerceModuleAttributesToBillingModuleCurrencies.map(
                (ecommerceModuleAttributeToBillingModuleCurrency) => {
                  return ecommerceModuleAttributeToBillingModuleCurrency.billingModuleCurrencyId;
                },
              ),
            },
          ],
        },
      },
    });

    if (!billingModuleCurrencies?.length) {
      throw new Error("Not found error. 'billingModuleCurrencies' not found");
    }

    return {
      ...ecommerceModuleProduct,
      productsToAttributes: ecommerceModuleProdctsToAttributes.map(
        (ecommerceModuleProdctToAttribute) => {
          return {
            ...ecommerceModuleProdctToAttribute,
            attribute: {
              ...ecommerceModuleAttributes.find((ecommerceModuleAttribute) => {
                return (
                  ecommerceModuleAttribute.id ===
                  ecommerceModuleProdctToAttribute.attributeId
                );
              }),
              attributesToBillingModuleCurrencies:
                ecommerceModuleAttributesToBillingModuleCurrencies
                  .filter((ecommerceModuleAttributeToBillingModuleCurrency) => {
                    return (
                      ecommerceModuleAttributeToBillingModuleCurrency.attributeId ===
                      ecommerceModuleProdctToAttribute.attributeId
                    );
                  })
                  .map((ecommerceModuleAttributeToBillingModuleCurrency) => {
                    return {
                      ...ecommerceModuleAttributeToBillingModuleCurrency,
                      billingModuleCurrency: billingModuleCurrencies.find(
                        (billingModuleCurrency) => {
                          return (
                            billingModuleCurrency.id ===
                            ecommerceModuleAttributeToBillingModuleCurrency.billingModuleCurrencyId
                          );
                        },
                      ),
                    };
                  }),
              attributeKeysToAttributes:
                ecommerceModuleAttributeKeysToAttributes
                  .filter((ecommerceModuleAttributeKeyToAttribute) => {
                    return (
                      ecommerceModuleAttributeKeyToAttribute.attributeId ===
                      ecommerceModuleProdctToAttribute.attributeId
                    );
                  })
                  .map((ecommerceModuleAttributeKeyToAttribute) => {
                    return {
                      ...ecommerceModuleAttributeKeyToAttribute,
                      attributeKey: ecommerceModuleAttributeKeys.find(
                        (ecommerceModuleAttributeKey) => {
                          return (
                            ecommerceModuleAttributeKey.id ===
                            ecommerceModuleAttributeKeyToAttribute.attributeKeyId
                          );
                        },
                      ),
                    };
                  }),
            },
          };
        },
      ),
      productsToFileStorageModuleFiles:
        ecommerceModuleProductsToFileStorageFiles,
    };
  }

  async getMessageFromRbacModuleSubject(
    props:
      | {
          jwtToken: string;
          rbacModuleSubject: IRbacModuleSubject;
          shouldReplySocialModuleProfile: ISocialModuleProfile;
          socialModuleChat: ISocialModuleChat;
          socialModuleMessage: ISocialModuleMessage;
          messageFromSocialModuleProfile: ISocialModuleProfile | null;
        }
      | {
          jwtToken: string;
          rbacModuleSubject: IRbacModuleSubject;
          shouldReplySocialModuleProfile: ISocialModuleProfile;
          socialModuleChat: ISocialModuleChat;
          socialModuleAction: ISocialModuleAction;
          messageFromSocialModuleProfile: ISocialModuleProfile | null;
        },
  ) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY is missing.");
    }

    if (!props.messageFromSocialModuleProfile) {
      throw new Error(
        "Validation error. 'props.messageFromSocialModuleProfile' is not passed",
      );
    }

    const senderId = telegramMessageSenderId();
    if (senderId) {
      const sender = await this.modules.rbac.subject.findById({ id: senderId });
      if (!sender || sender.variant !== "default")
        throw new Error("Forbidden error. Telegram sender is unavailable");
      return sender;
    }

    const messageFromRbacModuleSubjectsToSocialModuleProfiles =
      await this.modules.rbac.subjectsToSocialModuleProfiles.find({
        params: {
          filters: {
            and: [
              {
                column: "socialModuleProfileId",
                method: "eq",
                value: props.messageFromSocialModuleProfile.id,
              },
            ],
          },
        },
      });

    if (!messageFromRbacModuleSubjectsToSocialModuleProfiles?.length) {
      throw new Error(
        "Not found error. 'messageFromRbacModuleSubjectsToSocialModuleProfiles' not found",
      );
    }

    const everyMessageFromRbacModuleSubjectsToSocialModuleProfilesHasOneSubjectId =
      messageFromRbacModuleSubjectsToSocialModuleProfiles.every(
        (subjectsToSocialModuleProfiles) => {
          return (
            subjectsToSocialModuleProfiles.subjectId ===
            messageFromRbacModuleSubjectsToSocialModuleProfiles[0].subjectId
          );
        },
      );

    if (
      !everyMessageFromRbacModuleSubjectsToSocialModuleProfilesHasOneSubjectId
    ) {
      throw new Error(
        "Validation error. 'everyMessageFromRbacModuleSubjectsToSocialModuleProfilesHasOneSubjectId' in not passed.",
      );
    }

    const messageFromSubject = await this.modules.rbac.subject.findById({
      id: messageFromRbacModuleSubjectsToSocialModuleProfiles[0].subjectId,
    });

    if (!messageFromSubject) {
      throw new Error("Not found error. 'messageFromSubject' not found.");
    }

    return messageFromSubject;
  }
}
