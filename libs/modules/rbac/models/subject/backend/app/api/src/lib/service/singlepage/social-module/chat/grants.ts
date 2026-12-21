import {
  route as chatRoute,
  PLACED_ORDER_SUPPORT_CHAT_VARIANT,
} from "@sps/social/models/chat/sdk/model";
import { route as threadRoute } from "@sps/social/models/thread/sdk/model";
import { route as messageRoute } from "@sps/social/models/message/sdk/model";
import { route as membershipRoute } from "@sps/social/relations/profiles-to-chats/sdk/model";
import { route as chatThreadRoute } from "@sps/social/relations/chats-to-threads/sdk/model";
import { route as chatMessageRoute } from "@sps/social/relations/chats-to-messages/sdk/model";
import { route as threadMessageRoute } from "@sps/social/relations/threads-to-messages/sdk/model";
import { route as profileMessageRoute } from "@sps/social/relations/profiles-to-messages/sdk/model";
import { route as messageFileRoute } from "@sps/social/relations/messages-to-file-storage-module-files/sdk/model";
import { route as fileRoute } from "@sps/file-storage/models/file/sdk/model";
import { protectedFileContentPath } from "@sps/rbac/models/subject/sdk/model/src/lib/protected-file";
import { STORE_EMPLOYEE_CHAT_VARIANT } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-workspace";
import { v5 as uuidV5 } from "uuid";
import type { SubjectServiceDependencies } from "../../index";
import { criteria, inIds } from "../../ecommerce/customer-work/utils";

export type ChatGrantSubject = SubjectServiceDependencies<
  | "protectedContent"
  | "repository"
  | "isAuthorizedService"
  | "placedOrderSupport"
  | "crmWorkspace"
  | "customerWork"
>;

export class Service {
  constructor(protected readonly subject: ChatGrantSubject) {}

  private scopedPath(subjectId: string, chatId: string) {
    return `/api/rbac/subjects/${subjectId}/social-module/chats/${chatId}/threads`;
  }

  canReadScoped(subjectId: string, chatId: string) {
    return this.subject.protectedContent.hasGrant(
      subjectId,
      this.scopedPath(subjectId, chatId),
      "GET",
    );
  }

  async grantScoped(subjectId: string, chatId: string) {
    const role = await this.subject.protectedContent.personalRoleId(subjectId);
    await this.subject.protectedContent.issueRecordPermissions(
      [this.scopedPath(subjectId, chatId)],
      [role],
    );
  }

  async grantScopedFile(subjectId: string, chatId: string, fileId: string) {
    if (!(await this.canReadScoped(subjectId, chatId))) {
      return;
    }
    const roles = await this.roleIds(this.scopedPath(subjectId, chatId));
    for (const role of roles) {
      await this.subject.protectedContent.setRole(
        protectedFileContentPath("me", fileId),
        ["GET", "HEAD"],
        role,
        true,
      );
    }
  }

  async roleIds(path: string) {
    const { links } = await this.subject.protectedContent.grants(
      [path],
      ["GET"],
    );
    return [...new Set(links.map(({ roleId }) => roleId))];
  }

  async owner(subjectId: string, chatId: string) {
    if (!(await this.ordinary(chatId))) {
      return;
    }
    const role = await this.subject.protectedContent.personalRoleId(subjectId);
    await this.subject.protectedContent.issueRecordPermissions(
      [`${chatRoute}/${chatId}`],
      [role],
    );
    await this.markManaged(chatId);
  }

  private async ordinary(chatId: string) {
    const social = this.subject.modules.social;
    const chat = await social.chat.findById({ id: chatId });
    if (
      !chat ||
      [
        "customer-work",
        STORE_EMPLOYEE_CHAT_VARIANT,
        PLACED_ORDER_SUPPORT_CHAT_VARIANT,
      ].includes(chat.variant)
    ) {
      return false;
    }
    const tasks = await social.chatsToCrmModuleTasks.find(criteria({ chatId }));
    return tasks.length === 0;
  }

  private operation(chatId: string) {
    const type = "social-chat-record-grants";
    return { id: uuidV5(`${type}:${chatId}`, uuidV5.URL), type };
  }

  protected async managed(chatId: string) {
    return Boolean(
      await this.subject.module.action.findOperation(this.operation(chatId)),
    );
  }

  async markManaged(chatId: string) {
    const operation = this.operation(chatId);
    await this.subject.module.action.createOperation({
      id: operation.id,
      payload: { type: operation.type, chatId },
    });
  }

  /** Explicit migration of an approved legacy ordinary Chat only. */
  async convert(chatId: string, apply = false) {
    return this.subject.repository.withChatSettingsLock(chatId, async () => {
      const { social } = this.subject.modules;
      const [chat, owners, memberships, tasks] = await Promise.all([
        social.chat.findById({ id: chatId }),
        this.subject.module.subjectsToSocialModuleChats.find(
          criteria({ socialModuleChatId: chatId, variant: "owner" }),
        ),
        social.profilesToChats.find(criteria({ chatId })),
        social.chatsToCrmModuleTasks.find(criteria({ chatId })),
      ]);
      if (chat?.variant === PLACED_ORDER_SUPPORT_CHAT_VARIANT) {
        const participants =
          await this.subject.placedOrderSupport.scopeRecipients(chatId);
        return this.convertScoped(chatId, participants, 2, apply);
      }
      if (chat?.variant === STORE_EMPLOYEE_CHAT_VARIANT) {
        const participants =
          await this.subject.crmWorkspace.employees.scopeRecipients(chat);
        return this.convertScoped(chatId, participants, 1, apply);
      }
      if (chat?.variant === "customer-work" || tasks.length) {
        const participants =
          await this.subject.customerWork.scopeRecipients(chatId);
        return this.convertScoped(
          chatId,
          participants,
          Math.max(1, participants.length),
          apply,
        );
      }
      if (!chat || !["default", "ai-chat", "telegram"].includes(chat.variant)) {
        return {
          chatId,
          status: "ambiguous" as const,
          reason: "Chat variant does not support ordinary conversion",
        };
      }
      if (owners.length !== 1) {
        return {
          chatId,
          status: "ambiguous" as const,
          reason:
            "Confirm exactly one chat owner in the Subject–Chat relation before conversion",
        };
      }
      if (tasks.length || !memberships.length) {
        return {
          chatId,
          status: "ambiguous" as const,
          reason:
            "Chat has linked CRM tasks or no memberships; confirm its operational scope",
        };
      }
      if (await this.managed(chatId)) {
        return { chatId, status: "already-managed" as const };
      }
      const graph = await this.chatPaths(chatId, true);
      if (graph.ambiguous) {
        return {
          chatId,
          status: "ambiguous" as const,
          reason:
            "Messages, threads or private files have ambiguous placements",
        };
      }
      const current = await this.subject.protectedContent.grants(
        [
          ...graph.paths,
          ...graph.files.map((id) => `${fileRoute}/${id}`),
          ...graph.files.map((id) => protectedFileContentPath("me", id)),
        ],
        ["GET", "HEAD"],
      );
      if (current.permissions.length) {
        return { chatId, status: "existing-permissions" as const };
      }
      const subjects = new Map<string, Date | undefined>();
      for (const membership of memberships) {
        if (!["default", "invited"].includes(membership.variant)) {
          return {
            chatId,
            status: "ambiguous" as const,
            reason: "Membership variant needs separate confirmation",
          };
        }
        const [profile, recipients] = await Promise.all([
          social.profile.findById({ id: membership.profileId }),
          this.subjectsForProfile(membership.profileId),
        ]);
        if (
          !profile ||
          profile.variant === "hidden" ||
          recipients.length !== 1
        ) {
          return {
            chatId,
            status: "ambiguous" as const,
            reason: "Profile must have exactly one active Subject owner",
          };
        }
        const [recipient] = recipients;
        const history = await this.subject.repository.chatHistory({
          subjectId: recipient,
          chatId,
          profileId: profile.id,
        });
        if (!history) {
          return {
            chatId,
            status: "ambiguous" as const,
            reason: "Membership history could not be resolved",
          };
        }
        const previous = subjects.get(recipient);
        if (
          !subjects.has(recipient) ||
          (previous && (!history.after || previous > history.after))
        ) {
          subjects.set(recipient, history.after);
        }
      }
      if (!subjects.has(owners[0].subjectId)) {
        return {
          chatId,
          status: "ambiguous" as const,
          reason: "The confirmed chat owner is not an active participant",
        };
      }
      if (apply) {
        for (const [subjectId, after] of subjects) {
          const role =
            await this.subject.protectedContent.personalRoleId(subjectId);
          const visible = await this.chatPaths(chatId, true, after);
          await this.grant(visible.paths, visible.files, [role]);
        }
        await this.markManaged(chatId);
      }
      return {
        chatId,
        status: apply ? ("converted" as const) : ("eligible" as const),
        participants: [...subjects.keys()],
        paths: graph.paths.length,
        files: graph.files.length,
      };
    });
  }

  private async convertScoped(
    chatId: string,
    participants: string[],
    expectedParticipants: number,
    apply: boolean,
  ) {
    if (await this.managed(chatId)) {
      return { chatId, status: "already-managed" as const };
    }
    const graph = await this.chatPaths(chatId, true);
    if (participants.length !== expectedParticipants || graph.ambiguous) {
      return {
        chatId,
        status: "ambiguous" as const,
        reason:
          "Scoped conversation has ambiguous current participants or message placements",
      };
    }
    const scopePaths = participants.map((subjectId) =>
      this.scopedPath(subjectId, chatId),
    );
    const suffix = `/social-module/chats/${chatId}/threads`;
    const existing = await this.subject.module.role.module.permission.find({
      params: {
        filters: {
          and: [
            { column: "type", method: "eq", value: "HTTP" },
            { column: "method", method: "eq", value: "GET" },
            { column: "path", method: "like", value: suffix },
          ],
        },
      },
    });
    if (existing.some(({ path }) => path.endsWith(suffix))) {
      return { chatId, status: "existing-permissions" as const };
    }
    const current = await this.subject.protectedContent.grants(
      [
        ...scopePaths,
        ...graph.files.map((id) => protectedFileContentPath("me", id)),
      ],
      ["GET", "HEAD"],
    );
    if (current.permissions.length) {
      return { chatId, status: "existing-permissions" as const };
    }
    if (apply) {
      for (const subjectId of participants) {
        await this.grantScoped(subjectId, chatId);
        for (const fileId of graph.files) {
          await this.grantScopedFile(subjectId, chatId, fileId);
        }
      }
      await this.markManaged(chatId);
    }
    return {
      chatId,
      status: apply ? ("converted" as const) : ("eligible" as const),
      participants,
      paths: scopePaths.length,
      files: graph.files.length,
    };
  }

  async newThread(chatId: string, threadId: string, placementId: string) {
    const placements = await this.subject.modules.social.chatsToThreads.find(
      criteria({ threadId }),
    );
    if (placements.length !== 1 || placements[0].chatId !== chatId) {
      throw new Error("Conflict error. Thread belongs to another chat");
    }
    await this.forChat(chatId, [
      `${threadRoute}/${threadId}`,
      `${chatThreadRoute}/${placementId}`,
    ]);
  }

  async normalizeMessageThread(
    chatId: string,
    threadId: string,
    messageId: string,
  ) {
    return this.subject.repository.withChatSettingsLock(chatId, async () => {
      const social = this.subject.modules.social;
      const [chats, threads, messages] = await Promise.all([
        social.chatsToMessages.find(criteria({ messageId })),
        social.chatsToThreads.find(criteria({ threadId })),
        social.threadsToMessages.find(criteria({ messageId })),
      ]);
      if (
        chats.length !== 1 ||
        chats[0].chatId !== chatId ||
        threads.length !== 1 ||
        threads[0].chatId !== chatId ||
        messages.some((row) => row.threadId !== threadId) ||
        messages.length > 1
      ) {
        throw new Error(
          "Conflict error. The message has an ambiguous chat or thread placement",
        );
      }
      if (messages.length) {
        return messages[0];
      }
      const placement = await social.threadsToMessages.create({
        data: { threadId, messageId },
      });
      const roles = await this.roleIds(`${messageRoute}/${messageId}`);
      if (roles.length && (await this.ordinary(chatId))) {
        await this.subject.protectedContent.issueRecordPermissions(
          [`${threadMessageRoute}/${placement.id}`],
          roles,
        );
      }
      return placement;
    });
  }

  async forChat(chatId: string, paths: string[]) {
    const roles = await this.roleIds(`${chatRoute}/${chatId}`);
    if (roles.length && (await this.ordinary(chatId))) {
      await this.subject.protectedContent.issueRecordPermissions(paths, roles);
    }
  }

  async newMessage(chatId: string, messageId: string) {
    const roles = await this.roleIds(`${chatRoute}/${chatId}`);
    if (!roles.length || !(await this.ordinary(chatId))) {
      return;
    }
    const { paths, files, ambiguous } = await this.messagePaths(chatId, [
      messageId,
    ]);
    if (ambiguous) {
      throw new Error(
        "Conflict error. Message graph has an ambiguous placement",
      );
    }
    await this.grant(paths, files, roles);
  }

  async newAttachment(messageId: string, fileId: string, placementId: string) {
    // Apply the current message grants, including a member who can see that
    // message and excluding members invited after its placement.
    const roles = await this.roleIds(`${messageRoute}/${messageId}`);
    if (!roles.length) {
      return;
    }
    const placements =
      await this.subject.modules.social.messagesToFileStorageModuleFiles.find(
        criteria({ fileStorageModuleFileId: fileId }),
      );
    if (
      placements.length !== 1 ||
      placements[0].id !== placementId ||
      placements[0].messageId !== messageId
    ) {
      throw new Error("Conflict error. Attachment belongs to another message");
    }
    await this.grant([`${messageFileRoute}/${placementId}`], [fileId], roles);
  }

  protected async grant(paths: string[], files: string[], roles: string[]) {
    const grants = this.subject.protectedContent;
    await grants.issueRecordPermissions(
      [...paths, ...files.map((id) => `${fileRoute}/${id}`)],
      roles,
    );
    for (const id of files) {
      for (const role of roles) {
        await grants.setRole(
          protectedFileContentPath("me", id),
          ["GET", "HEAD"],
          role,
          true,
        );
      }
    }
  }

  async subjectsForProfile(profileId: string) {
    const links = await this.subject.module.subjectsToSocialModuleProfiles.find(
      criteria({ socialModuleProfileId: profileId }),
    );
    return [
      ...new Set(
        links
          .filter(({ variant }) =>
            ["default", "telegram", "telegram-personal-ai-agent"].includes(
              variant,
            ),
          )
          .map(({ subjectId }) => subjectId),
      ),
    ];
  }

  async invite(chatId: string, subjectId: string, fullHistory: boolean) {
    if (!(await this.ordinary(chatId))) {
      return;
    }
    const role = await this.subject.protectedContent.personalRoleId(subjectId);
    const { paths, files, ambiguous } = await this.chatPaths(
      chatId,
      fullHistory,
    );
    if (ambiguous) {
      throw new Error("Conflict error. Chat graph has an ambiguous placement");
    }
    await this.grant(paths, files, [role]);
  }

  async telegramMember(
    chatId: string,
    subjectId: string,
    membershipId: string,
  ) {
    await this.invite(chatId, subjectId, true);
    const role = await this.subject.protectedContent.personalRoleId(subjectId);
    await this.subject.protectedContent.issueRecordPermissions(
      [`${membershipRoute}/${membershipId}`],
      [role],
    );
    await this.markManaged(chatId);
  }

  async remove(chatId: string, subjectId: string) {
    const grants = this.subject.protectedContent;
    const assigned = await this.subject.module.subjectsToRoles.find(
      criteria({ subjectId }),
    );
    if (!assigned.length) {
      return;
    }
    const roles = await this.subject.module.role.find(
      inIds(
        "id",
        assigned.map(({ roleId }) => roleId),
        { variant: "personal" },
      ),
    );
    if (!roles.length) {
      return;
    }
    const role = await grants.existingPersonalRoleId(subjectId);
    const { paths, files, ambiguous } = await this.chatPaths(chatId, true);
    if (ambiguous) {
      throw new Error("Conflict error. Chat graph has an ambiguous placement");
    }
    await this.revoke(paths, files, role);
  }

  /** Revoke records outside the retained history of a participating Subject. */
  async revokeHistory(
    chatId: string,
    subjectId: string,
    after: Date,
    role: string,
  ) {
    const messages = await this.subject.modules.social.chatsToMessages.find(
      criteria({ chatId }),
    );
    const expired = messages
      .filter((row) => row.createdAt <= after)
      .map(({ messageId }) => messageId);
    const { paths, files, ambiguous } = await this.messagePaths(
      chatId,
      expired,
    );
    if (ambiguous) {
      throw new Error("Conflict error. Chat graph has an ambiguous placement");
    }
    await this.revoke(paths, files, role);
  }

  protected async revoke(paths: string[], files: string[], role: string) {
    const grants = this.subject.protectedContent;
    const readablePaths = [
      ...paths,
      ...files.map((id) => `${fileRoute}/${id}`),
    ];
    const { permissions, links } = await grants.grants(readablePaths, ["GET"]);
    const own = new Set(
      links
        .filter(({ roleId }) => roleId === role)
        .map(({ permissionId }) => permissionId),
    );
    for (const { id, path } of permissions) {
      if (own.has(id)) {
        await grants.setRole(path, ["GET"], role, false);
      }
    }
    for (const id of files) {
      await grants.setRole(
        protectedFileContentPath("me", id),
        ["GET", "HEAD"],
        role,
        false,
      );
    }
  }

  async chatPaths(chatId: string, history: boolean, after?: Date) {
    const social = this.subject.modules.social;
    const threads = await social.chatsToThreads.find(criteria({ chatId }));
    const allThreads = threads.length
      ? await social.chatsToThreads.find(
          inIds(
            "threadId",
            threads.map(({ threadId }) => threadId),
          ),
        )
      : [];
    const exclusiveThreads = threads.filter(
      ({ threadId }) =>
        allThreads.filter((row) => row.threadId === threadId).length === 1,
    );
    const paths = [
      `${chatRoute}/${chatId}`,
      ...exclusiveThreads.flatMap(({ id, threadId }) => [
        `${chatThreadRoute}/${id}`,
        `${threadRoute}/${threadId}`,
      ]),
    ];
    if (!history && !after) {
      return {
        paths,
        files: [],
        ambiguous: exclusiveThreads.length !== threads.length,
      };
    }
    const messages = await social.chatsToMessages.find(criteria({ chatId }));
    const messageIds = messages
      .filter((row) => !after || row.createdAt > after)
      .map(({ messageId }) => messageId);
    const graph = await this.messagePaths(chatId, messageIds);
    return {
      paths: [...paths, ...graph.paths],
      files: graph.files,
      ambiguous: exclusiveThreads.length !== threads.length || graph.ambiguous,
    };
  }

  protected async messagePaths(chatId: string, messageIds: string[]) {
    if (!messageIds.length) {
      return { paths: [], files: [], ambiguous: false };
    }
    const social = this.subject.modules.social;
    const query = inIds("messageId", messageIds);
    const [chatLinks, threads, authors, files] = await Promise.all([
      social.chatsToMessages.find(query),
      social.threadsToMessages.find(query),
      social.profilesToMessages.find(query),
      social.messagesToFileStorageModuleFiles.find(query),
    ]);
    const placedThreads = threads.length
      ? await social.chatsToThreads.find(
          inIds(
            "threadId",
            threads.map(({ threadId }) => threadId),
          ),
        )
      : [];
    const exclusive = new Set(
      messageIds.filter((messageId) => {
        const placements = chatLinks.filter(
          (row) => row.messageId === messageId,
        );
        const linkedThreads = threads.filter(
          (row) => row.messageId === messageId,
        );
        if (
          placements.length !== 1 ||
          placements[0].chatId !== chatId ||
          linkedThreads.length !== 1
        ) {
          return false;
        }
        const threadPlacements = placedThreads.filter(
          (row) => row.threadId === linkedThreads[0].threadId,
        );
        return (
          threadPlacements.length === 1 && threadPlacements[0].chatId === chatId
        );
      }),
    );
    const allFiles = files.length
      ? await social.messagesToFileStorageModuleFiles.find(
          inIds(
            "fileStorageModuleFileId",
            files.map(({ fileStorageModuleFileId }) => fileStorageModuleFileId),
          ),
        )
      : [];
    const privateFiles = files.filter(
      ({ variant }) => variant === "chat-attachment",
    );
    const exclusiveFiles = privateFiles.filter(
      ({ messageId, fileStorageModuleFileId }) =>
        exclusive.has(messageId) &&
        allFiles.filter(
          (row) => row.fileStorageModuleFileId === fileStorageModuleFileId,
        ).length === 1,
    );
    return {
      paths: [
        ...[...exclusive].map((id) => `${messageRoute}/${id}`),
        ...chatLinks
          .filter(({ messageId }) => exclusive.has(messageId))
          .map(({ id }) => `${chatMessageRoute}/${id}`),
        ...threads
          .filter(({ messageId }) => exclusive.has(messageId))
          .map(({ id }) => `${threadMessageRoute}/${id}`),
        ...authors
          .filter(({ messageId }) => exclusive.has(messageId))
          .map(({ id }) => `${profileMessageRoute}/${id}`),
        ...files
          .filter(({ messageId }) => exclusive.has(messageId))
          .map(({ id }) => `${messageFileRoute}/${id}`),
      ],
      files: exclusiveFiles.map(
        ({ fileStorageModuleFileId }) => fileStorageModuleFileId,
      ),
      ambiguous:
        exclusive.size !== new Set(messageIds).size ||
        privateFiles.length !== exclusiveFiles.length,
    };
  }
}
