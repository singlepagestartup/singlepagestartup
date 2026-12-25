import { INVITED_CHAT_MEMBER_VARIANT } from "@sps/social/relations/profiles-to-chats/sdk/model";
import type {
  IModel as Message,
  IInsertSchema as MessageInsert,
  IPrivateChatAttachment,
} from "@sps/social/models/message/sdk/model";
import type { IModel as MessageFile } from "@sps/social/relations/messages-to-file-storage-module-files/sdk/model";
import { PLACED_ORDER_SUPPORT_CHAT_VARIANT } from "@sps/social/models/chat/sdk/model";
import { Service as History } from "../../../../startup/social-module/chat/history";
import type { ChatHistorySubject } from "../history";
import type { SubjectServiceDependencies } from "../../../index";
import { criteria, inIds } from "../../../ecommerce/customer-work/utils";
import { Service as Grants } from "../../../../startup/social-module/chat/grants";

interface IChatScope {
  subjectId: string;
  profileId?: string;
  chatId: string;
  threadId?: string;
}

interface ICreateInput extends IChatScope {
  profileId: string;
  threadId: string;
  data: MessageInsert;
  files: File[];
  findExisting?: () => Promise<Message | undefined>;
}

interface IUpdateInput extends IChatScope {
  profileId: string;
  messageId: string;
  data: Partial<Message>;
  files: File[];
}

export class Service {
  constructor(
    protected readonly subject: ChatHistorySubject &
      SubjectServiceDependencies<"placedOrderSupport" | "protectedContent">,
  ) {}

  // An unrecognized or missing chat must never switch to a public upload.
  usesPrivateStorage(variant: string | undefined) {
    return variant !== "ai-chat" && variant !== "telegram";
  }

  async create(input: ICreateInput) {
    const social = this.subject.modules.social;
    return this.subject.repository.withChatSettingsLock(
      input.chatId,
      async () => {
        const chat = await social.chat.findById({ id: input.chatId });
        if (chat?.variant === PLACED_ORDER_SUPPORT_CHAT_VARIANT) {
          await this.subject.placedOrderSupport.assertCanSend(input);
        }
        if (
          !(await this.hasMembership(input)) ||
          !(await this.isOrdinaryThread(input.chatId, input.threadId))
        ) {
          throw new Error("Not Found error. The chat is unavailable");
        }
        await new History(this.subject).start(input);
        const existing = await input.findExisting?.();
        if (existing) {
          await new History(this.subject).assertReadable(input, existing.id);
          return { message: existing };
        }

        const { id: _messageId, ...data } = input.data;
        const message =
          chat?.variant === PLACED_ORDER_SUPPORT_CHAT_VARIANT
            ? await social.message.createPlacedOrderSupportMessage({
                description: data.description ?? null,
                sourceSystemId: data.sourceSystemId ?? undefined,
              })
            : await social.message.create({ data });
        const placement =
          chat?.variant === "default"
            ? {
                createdAt: await this.subject.repository.chatPlacementTime(
                  input.chatId,
                  "send",
                ),
              }
            : {};
        await social.chatsToMessages.create({
          data: { messageId: message.id, chatId: input.chatId, ...placement },
        });
        await social.threadsToMessages.create({
          data: {
            messageId: message.id,
            threadId: input.threadId,
            ...placement,
          },
        });
        await social.profilesToMessages.create({
          data: { messageId: message.id, profileId: input.profileId },
        });
        const privateAttachments = await this.store(message.id, input.files);
        if (chat?.variant === PLACED_ORDER_SUPPORT_CHAT_VARIANT) {
          for (const { id } of privateAttachments) {
            await this.subject.placedOrderSupport.grantFile(input.chatId, id);
          }
        }
        await new Grants(this.subject).newMessage(input.chatId, message.id);
        return { message, privateAttachments };
      },
    );
  }

  async update(input: IUpdateInput) {
    const social = this.subject.modules.social;
    return this.subject.repository.withChatSettingsLock(
      input.chatId,
      async () => {
        const [placement, authors, member] = await Promise.all([
          this.messageScope(input.messageId),
          social.profilesToMessages.find(
            criteria({
              messageId: input.messageId,
              profileId: input.profileId,
              variant: "default",
            }),
          ),
          this.hasMembership(input),
        ]);
        if (
          !placement ||
          placement.chatId !== input.chatId ||
          !authors.length ||
          !member
        ) {
          throw new Error(
            "Not Found error. The message is unavailable in this chat",
          );
        }

        await new History(this.subject).assertReadable(input, input.messageId);
        const { id: _messageId, ...data } = input.data;
        const message = await social.message.update({
          id: input.messageId,
          data,
        });
        if (!message) {
          throw new Error(
            "Not Found error. The message is unavailable in this chat",
          );
        }
        const rows = await social.messagesToFileStorageModuleFiles.find({
          params: {
            ...criteria({ messageId: message.id }).params,
            orderBy: { and: [{ column: "orderIndex", method: "desc" }] },
            limit: 1,
          },
        });
        await this.store(
          message.id,
          input.files,
          (rows[0]?.orderIndex ?? -1) + 1,
        );
        return message;
      },
    );
  }

  // Count every placement, including links outside the requested chat.
  protected async uniqueAttachments(ids: string[]) {
    const links =
      await this.subject.modules.social.messagesToFileStorageModuleFiles.find(
        inIds("fileStorageModuleFileId", ids),
      );
    return this.uniqueLinks(
      links,
      (link) => link.fileStorageModuleFileId,
      "chat-attachment",
    );
  }

  private uniqueLinks<T extends { variant: string }>(
    links: T[],
    key: (link: T) => string,
    variant: string,
  ) {
    const unique = new Map<string, T | undefined>();
    for (const link of links) {
      const id = key(link);
      unique.set(
        id,
        !unique.has(id) && link.variant === variant ? link : undefined,
      );
    }
    return unique;
  }

  async canRead(subjectId: string, fileId: string) {
    const link = (await this.uniqueAttachments([fileId])).get(fileId);
    if (!link) {
      return false;
    }
    const scope = await this.messageScope(link.messageId);
    if (!scope) {
      return false;
    }
    const visible = await this.readableMessages({ ...scope, subjectId }, [
      { id: link.messageId },
    ]);
    return visible.length > 0;
  }

  protected async readableMessages<T extends { id: string }>(
    scope: IChatScope,
    messages: T[],
  ): Promise<T[]> {
    const history = new History(this.subject);
    if (await this.hasMembership(scope)) {
      const after = await history.start(scope);
      return history.visible(scope, after, messages);
    }
    if (await history.canObserve(scope)) {
      return messages;
    }
    return [];
  }

  async hasMembership({ subjectId, chatId, profileId, threadId }: IChatScope) {
    const social = this.subject.modules.social;
    const chat = await social.chat.findById({ id: chatId });
    if (!chat) return false;
    if (chat.variant === PLACED_ORDER_SUPPORT_CHAT_VARIANT) {
      return this.subject.placedOrderSupport.canRead({
        subjectId,
        chatId,
        profileId,
        threadId,
      });
    }
    const owners =
      await this.subject.module.subjectsToSocialModuleProfiles.find(
        criteria({
          subjectId,
          ...(profileId && { socialModuleProfileId: profileId }),
        }),
      );
    const profileIds = owners
      .filter(({ variant }) => variant === "default" || variant === "telegram")
      .map(({ socialModuleProfileId }) => socialModuleProfileId);
    if (!profileIds.length) {
      return false;
    }

    const members = await social.profilesToChats.find(
      inIds("profileId", profileIds, { chatId }),
    );
    const activeIds = members
      .filter(
        ({ variant }) =>
          variant === "default" || variant === INVITED_CHAT_MEMBER_VARIANT,
      )
      .map(({ profileId: memberId }) => memberId);
    if (!activeIds.length) {
      return false;
    }

    const profiles = await social.profile.find(inIds("id", activeIds));
    return profiles.some(({ variant }) => variant !== "hidden");
  }

  async isOrdinaryThread(chatId: string, threadId: string) {
    const social = this.subject.modules.social;
    const [chat, thread, placements] = await Promise.all([
      social.chat.findById({ id: chatId }),
      social.thread.findById({ id: threadId }),
      social.chatsToThreads.find(this.exclusiveLink({ threadId })),
    ]);
    const [placement] = placements;
    if (
      !chat ||
      !["default", PLACED_ORDER_SUPPORT_CHAT_VARIANT].includes(chat.variant) ||
      !thread ||
      !["default", "custom"].includes(thread.variant) ||
      placements.length !== 1 ||
      placement.chatId !== chatId ||
      !["default", "custom"].includes(placement.variant)
    ) {
      return false;
    }
    const task = await social.chatsToCrmModuleTasks.forThread(threadId, chatId);
    return !task;
  }

  async messageScope(messageId: string) {
    const message = await this.subject.modules.social.message.findById({
      id: messageId,
    });
    if (message) {
      return (await this.messageScopes([message])).get(messageId);
    }
    return undefined;
  }

  protected async messageScopes(messages: Message[]) {
    const scopes = new Map<string, { chatId: string; threadId: string }>();
    const eligible = messages.filter(
      (message) =>
        message.variant !== "hidden" &&
        message.variant !== "customer-work" &&
        !message.workReplyKey,
    );
    if (!eligible.length) return scopes;
    const social = this.subject.modules.social;
    const query = inIds(
      "messageId",
      eligible.map((message) => message.id),
    );
    const [chatLinks, threadLinks] = await Promise.all([
      social.chatsToMessages.find(query),
      social.threadsToMessages.find(query),
    ]);
    const chats = this.uniqueLinks(
      chatLinks,
      (link) => link.messageId,
      "default",
    );
    const threads = this.uniqueLinks(
      threadLinks,
      (link) => link.messageId,
      "default",
    );
    // A timeline can contain many messages from the same thread. Resolve that
    // pair once per read, and never reuse it across requests.
    const checked = new Map<string, boolean>();
    for (const { id } of eligible) {
      const chatId = chats.get(id)?.chatId;
      const threadId = threads.get(id)?.threadId;
      if (!chatId || !threadId) continue;
      const key = chatId + "/" + threadId;
      if (!checked.has(key)) {
        checked.set(key, await this.isOrdinaryThread(chatId, threadId));
      }
      if (checked.get(key)) scopes.set(id, { chatId, threadId });
    }
    return scopes;
  }

  private async store(messageId: string, files: File[], startIndex = 0) {
    const { fileStorage, social } = this.subject.modules;
    const attachments: IPrivateChatAttachment[] = [];
    for (const [index, attachment] of files.entries()) {
      const file = await fileStorage.file.createPrivateFile(
        attachment,
        "chat-attachment",
      );
      const placement = await social.messagesToFileStorageModuleFiles.create({
        data: {
          messageId,
          fileStorageModuleFileId: file.id,
          orderIndex: startIndex + index,
          variant: "chat-attachment",
        },
      });
      await new Grants(this.subject).newAttachment(
        messageId,
        file.id,
        placement.id,
      );
      attachments.push({
        id: file.id,
        name: file.name,
        mimeType: file.mimeType,
        source: "chat" as const,
      });
    }
    return attachments;
  }

  async describe(scope: IChatScope, messages: Message[], links: MessageFile[]) {
    const result = new Map<string, IPrivateChatAttachment[]>();
    const privateLinks = links.filter(
      ({ variant }) => variant === "chat-attachment",
    );
    if (!privateLinks.length) {
      return result;
    }

    const visible = await this.readableMessages(scope, messages);
    const allowed = new Set(visible.map(({ id }) => id));
    const fileIds = [
      ...new Set(
        privateLinks
          .filter((link) => allowed.has(link.messageId))
          .map(({ fileStorageModuleFileId }) => fileStorageModuleFileId),
      ),
    ];
    if (!fileIds.length) return result;
    const [records, unique] = await Promise.all([
      this.subject.modules.fileStorage.file.privateContent.metadataByIds(
        fileIds,
      ),
      this.uniqueAttachments(fileIds),
    ]);
    const privateFiles = new Map(
      records
        .filter((file) => file.variant === "chat-attachment")
        .map((file) => [file.id, file]),
    );
    const attachments = new Map<string, MessageFile[]>();
    for (const link of privateLinks) {
      if (
        privateFiles.has(link.fileStorageModuleFileId) &&
        unique.get(link.fileStorageModuleFileId)?.messageId === link.messageId
      ) {
        const items = attachments.get(link.messageId) ?? [];
        items.push(link);
        attachments.set(link.messageId, items);
      }
    }
    const scopes = await this.messageScopes(
      visible.filter(({ id }) => attachments.has(id)),
    );
    for (const [messageId, items] of attachments) {
      const placement = scopes.get(messageId);
      if (
        !placement ||
        placement.chatId !== scope.chatId ||
        (scope.threadId && placement.threadId !== scope.threadId)
      ) {
        continue;
      }
      const descriptors = items.flatMap((item) => {
        const file = privateFiles.get(item.fileStorageModuleFileId);
        if (!file?.mimeType) {
          return [];
        }
        return [
          {
            id: file.id,
            name: file.adminTitle,
            mimeType: file.mimeType,
            source: "chat" as const,
          },
        ];
      });
      result.set(messageId, descriptors);
    }
    return result;
  }

  private exclusiveLink(fields: Record<string, string>) {
    const { params } = criteria(fields);
    return { params: { ...params, limit: 2 } };
  }
}
