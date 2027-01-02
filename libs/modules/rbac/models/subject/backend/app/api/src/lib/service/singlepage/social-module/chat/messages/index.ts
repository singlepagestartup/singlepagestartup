import type { SubjectServiceDependencies } from "../../../index";
import type {
  IModel,
  IChatMessage,
  IChatAttachmentIndexEntry,
} from "@sps/social/models/message/sdk/model";
import { STORE_EMPLOYEE_TRAINING_KEY_PREFIX } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";
import { CHAT_THREAD_MESSAGES_PAGE_SIZE } from "@sps/shared-utils";
import { getLocalizedAlternativeText } from "@sps/shared-utils/localized-text";
import { assertKnowledgeAttachmentBytes } from "@sps/backend-utils";
import { Service as Presentations } from "../../../../startup/social-module/chat/presentations";
import { Service as History } from "../../../../startup/social-module/chat/history";
import type { ChatHistorySubject } from "../history";
import { Service as Attachments } from "../../../../startup/social-module/chat/attachments";
import {
  customerWorkAttachments,
  projectCustomerWorkAttachments,
} from "../../../ecommerce/customer-work/media";
import { criteria } from "../../../ecommerce/customer-work/utils";

interface IMessageReadScope {
  subjectId: string;
  profileId?: string;
  chatId: string;
  threadId?: string;
}

export class Service {
  constructor(
    readonly service: ChatHistorySubject &
      SubjectServiceDependencies<
        "workExecutions" | "placedOrderSupport" | "chatActivityRead"
      >,
  ) {}

  async editable(input: {
    subjectId: string;
    chatId: string;
    messageId: string;
    profileId: string;
  }) {
    const social = this.service.modules.social;
    const [memberships, authors, placements] = await Promise.all([
      social.profilesToChats.find(
        criteria({ chatId: input.chatId, profileId: input.profileId }),
      ),
      social.profilesToMessages.find(
        criteria({
          messageId: input.messageId,
          profileId: input.profileId,
          variant: "default",
        }),
      ),
      social.chatsToMessages.find(criteria({ messageId: input.messageId })),
    ]);
    if (
      !memberships.some((link) => link.variant !== "hidden") ||
      !authors.length ||
      placements.length !== 1 ||
      placements[0].chatId !== input.chatId ||
      placements[0].variant !== "default"
    ) {
      throw new Error(
        "Not Found error. The message is unavailable in this chat",
      );
    }
    await new History(this.service).assertReadable(input, input.messageId);
    const message = await this.service.modules.social.message.findById({
      id: input.messageId,
    });
    if (!message) {
      throw new Error(
        "Not Found error. The message is unavailable in this chat",
      );
    }
    if (message.variant === "customer-work" || message.workReplyKey) {
      throw new Error(
        "Forbidden error. Work conversation messages cannot be changed",
      );
    }
    return message;
  }

  private async attachmentRecords(messageIds: string[]) {
    if (!messageIds.length) {
      return { links: [], records: [] };
    }
    const links =
      await this.service.modules.social.messagesToFileStorageModuleFiles.find({
        params: {
          filters: {
            and: [
              { column: "messageId", method: "inArray", value: messageIds },
            ],
          },
          orderBy: {
            and: [
              { column: "orderIndex", method: "asc" },
              { column: "id", method: "asc" },
            ],
          },
        },
      });
    const fileIds = [
      ...new Set(
        links
          .filter(({ variant }) => variant !== "chat-attachment")
          .map(({ fileStorageModuleFileId }) => fileStorageModuleFileId),
      ),
    ];
    const records: NonNullable<
      Awaited<
        ReturnType<
          SubjectServiceDependencies["modules"]["fileStorage"]["file"]["find"]
        >
      >
    > = [];
    for (
      let offset = 0;
      offset < fileIds.length;
      offset += CHAT_THREAD_MESSAGES_PAGE_SIZE
    ) {
      const ids = fileIds.slice(
        offset,
        offset + CHAT_THREAD_MESSAGES_PAGE_SIZE,
      );
      const batch = await this.service.modules.fileStorage.file.find({
        params: {
          filters: { and: [{ column: "id", method: "inArray", value: ids }] },
        },
      });
      records.push(...(batch ?? []));
    }
    return { links, records };
  }

  /** The caller holds a read-only snapshot across keyset pages of thread membership. */
  async threadAttachmentIndex(
    threadId: string,
    scope?: IMessageReadScope,
    after?: Date,
  ): Promise<IChatAttachmentIndexEntry[]> {
    const found = new Map<
      string,
      { createdAt: number; entry: IChatAttachmentIndexEntry }
    >();
    let cursor: string | undefined;
    let hasMore = true;
    while (hasMore) {
      const links = await this.service.modules.social.threadsToMessages.find({
        params: {
          filters: {
            and: [
              { column: "threadId", method: "eq", value: threadId },
              ...(after
                ? [{ column: "createdAt", method: "gt" as const, value: after }]
                : []),
              ...(cursor
                ? [{ column: "id", method: "gt" as const, value: cursor }]
                : []),
            ],
          },
          orderBy: { and: [{ column: "id", method: "asc" }] },
          limit: CHAT_THREAD_MESSAGES_PAGE_SIZE,
        },
      });
      if (!links.length) {
        break;
      }
      const messages = await this.service.modules.social.message.find({
        params: {
          filters: {
            and: [
              {
                column: "id",
                method: "inArray",
                value: links.map(({ messageId }) => messageId),
              },
            ],
          },
        },
      });
      const dates = new Map(
        messages.map(({ id, createdAt }) => [
          id,
          new Date(createdAt).getTime(),
        ]),
      );
      const eligible = scope
        ? await new History(this.service).visible(scope, after, messages)
        : messages;
      const entries = await this.attachmentIndex(eligible, scope);
      for (const entry of entries) {
        found.set(entry.id, { createdAt: dates.get(entry.id)!, entry });
      }
      cursor = links[links.length - 1].id;
      hasMore = links.length === CHAT_THREAD_MESSAGES_PAGE_SIZE;
    }
    return Array.from(found.values())
      .sort(
        (a, b) =>
          a.createdAt - b.createdAt || a.entry.id.localeCompare(b.entry.id),
      )
      .map(({ entry }) => entry);
  }

  async attachmentIndex(
    messages: IModel[],
    scope?: IMessageReadScope,
  ): Promise<IChatAttachmentIndexEntry[]> {
    const publicIds = messages
      .filter(({ variant }) => variant !== "customer-work")
      .map(({ id }) => id);
    const { links, records } = await this.attachmentRecords(publicIds);
    const descriptors = scope
      ? await new Attachments(this.service).describe(scope, messages, links)
      : new Map();
    const files = new Map(
      (records ?? []).map((file) => [
        file.id,
        {
          id: file.id,
          name:
            file.adminTitle ||
            getLocalizedAlternativeText(file.alt) ||
            file.file.split(/[?#]/)[0].split("/").at(-1) ||
            "",
        },
      ]),
    );
    const refs = new Map<
      string,
      IChatAttachmentIndexEntry["publicAttachmentRefs"]
    >();
    for (const link of links) {
      const file = files.get(link.fileStorageModuleFileId);
      if (file) {
        const attached = refs.get(link.messageId) ?? [];
        attached.push(file);
        refs.set(link.messageId, attached);
      }
    }
    const result: IChatAttachmentIndexEntry[] = [];
    for (const message of messages) {
      const privateAttachments = customerWorkAttachments(message).map(
        ({ id, name, mimeType }) => ({ id, name, mimeType }),
      );
      privateAttachments.push(...(descriptors.get(message.id) ?? []));
      const publicAttachmentRefs = refs.get(message.id) ?? [];
      if (privateAttachments.length || publicAttachmentRefs.length) {
        result.push({
          id: message.id,
          variant: message.variant,
          privateAttachments,
          publicAttachmentRefs,
        });
      }
    }
    return result;
  }

  async privateAttachmentDescriptions(
    scope: IMessageReadScope,
    message: IModel,
  ) {
    const links =
      await this.service.modules.social.messagesToFileStorageModuleFiles.find({
        params: {
          ...criteria({ messageId: message.id, variant: "chat-attachment" })
            .params,
          orderBy: {
            and: [
              { column: "orderIndex", method: "asc" },
              { column: "id", method: "asc" },
            ],
          },
        },
      });
    const descriptors = await new Attachments(this.service).describe(
      scope,
      [message],
      links,
    );
    return descriptors.get(message.id) ?? [];
  }

  async enrich(
    messages: IModel[],
    scope?: IMessageReadScope,
  ): Promise<IChatMessage[]> {
    if (!messages.length) return [];
    const params = {
      filters: {
        and: [
          {
            column: "messageId",
            method: "inArray" as const,
            value: messages.map((m) => m.id),
          },
        ],
      },
    };
    const [profileLinks, { links, records: files }] = await Promise.all([
      this.service.modules.social.profilesToMessages.find({ params }),
      this.attachmentRecords(messages.map(({ id }) => id)),
    ]);
    const descriptors = scope
      ? await new Attachments(this.service).describe(scope, messages, links)
      : new Map();
    const safeFiles: NonNullable<typeof files> = [];
    for (const file of files || []) {
      try {
        assertKnowledgeAttachmentBytes({
          bytes: new Uint8Array(),
          name: file.extension ? "file." + file.extension : file.file,
          mimeType: file.mimeType || undefined,
        });
        assertKnowledgeAttachmentBytes({
          bytes: await this.service.modules.fileStorage.file.readBytes(file),
          name: file.file,
          mimeType: file.mimeType || undefined,
        });
        safeFiles.push(file);
      } catch (error) {
        safeFiles.push({
          ...file,
          mimeType:
            error instanceof Error && /SVG/.test(error.message)
              ? "image/svg+xml"
              : "application/x-knowledge-unavailable",
        });
      }
    }
    const filesById = new Map(safeFiles.map((file) => [file.id, file]));
    const messageIds = new Set(messages.map((message) => message.id));
    const scopedAuthors = profileLinks.filter(
      (link) => link.variant === "default" && messageIds.has(link.messageId),
    );
    const readLinks = profileLinks.filter(
      (link) => link.variant === "read" && messageIds.has(link.messageId),
    );
    const readScope = scope?.threadId
      ? { ...scope, threadId: scope.threadId }
      : undefined;
    const ownMessages =
      readScope && readLinks.length
        ? await this.service.chatActivityRead.authoredThreadMessages({
            ...readScope,
            messageIds: [...new Set(readLinks.map((link) => link.messageId))],
          })
        : new Set<string>();
    const readerLinks = readLinks.filter(
      (link) =>
        ownMessages.has(link.messageId) &&
        !scopedAuthors.some(
          (author) =>
            author.messageId === link.messageId &&
            author.profileId === link.profileId,
        ),
    );
    const profiles = await new Presentations(this.service).find([
      ...scopedAuthors.map((link) => link.profileId),
      ...readerLinks.map((link) => link.profileId),
    ]);
    const replyIds = readScope
      ? messages
          .filter(
            (m) =>
              m.workReplyKey ||
              m.sourceSystemId?.startsWith(
                STORE_EMPLOYEE_TRAINING_KEY_PREFIX + "reply:",
              ),
          )
          .map((m) => m.id)
      : [];
    const snapshot = replyIds.length
      ? await (await this.service.workExecutions()).chatContext(replyIds)
      : undefined;
    return messages.map((message) => ({
      ...projectCustomerWorkAttachments(message),
      ...(snapshot?.messageId === message.id && {
        agentContext: snapshot.usage,
      }),
      ...(descriptors.has(message.id) && {
        privateAttachments: descriptors.get(message.id),
      }),
      readerProfileIds: readLinks
        .filter(
          (link) =>
            link.messageId === message.id &&
            (!readScope?.profileId ||
              ownMessages.has(message.id) ||
              link.profileId === readScope.profileId),
        )
        .map((link) => link.profileId),
      ...(ownMessages.has(message.id) && {
        readReceipts: readerLinks
          .filter((link) => link.messageId === message.id)
          .flatMap((link) => {
            const profile = profiles.get(link.profileId);
            return profile ? [{ profile, readAt: link.createdAt }] : [];
          })
          .sort(
            (a, b) =>
              new Date(b.readAt).getTime() - new Date(a.readAt).getTime() ||
              a.profile.id.localeCompare(b.profile.id),
          ),
      }),
      authorProfileIds: scopedAuthors
        .filter((link) => link.messageId === message.id)
        .map((link) => link.profileId),
      authorProfiles: scopedAuthors
        .filter((link) => link.messageId === message.id)
        .flatMap((link) => {
          const profile = profiles.get(link.profileId);
          return profile ? [profile] : [];
        }),
      attachments: links
        .filter((link) => link.messageId === message.id)
        .sort((a, b) => (a.orderIndex || 0) - (b.orderIndex || 0))
        .flatMap((link) =>
          filesById.has(link.fileStorageModuleFileId)
            ? [filesById.get(link.fileStorageModuleFileId)!]
            : [],
        ),
    }));
  }
}
