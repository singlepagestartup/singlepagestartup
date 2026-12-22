import type { SubjectServiceDependencies } from "../../../index";
import { UUID_VALUE_REGEX } from "@sps/shared-utils";
import type { IModel as Action } from "@sps/social/models/action/sdk/model";
import { PLACED_ORDER_SUPPORT_CHAT_VARIANT } from "@sps/social/models/chat/sdk/model";

interface IScope {
  subjectId: string;
  profileId?: string;
  chatId: string;
  threadId?: string;
}

export type ChatHistorySubject = SubjectServiceDependencies<
  | "repository"
  | "isAuthorizedService"
  | "socialModuleChatLifecycleIsSubjectAdmin"
  | "customerWork"
  | "protectedContent"
  | "crmWorkspace"
>;

export class Service {
  constructor(protected readonly subject: ChatHistorySubject) {}

  async canObserve({ subjectId, chatId }: IScope) {
    if (
      !(await this.subject.isAuthorizedService.hasRootPermission(subjectId))
    ) {
      return false;
    }
    const chat = await this.subject.modules.social.chat.findById({
      id: chatId,
    });
    if (chat?.variant !== "default") {
      return false;
    }
    // A task can own a conversation even when the Chat uses the default variant.
    const access = await this.subject.customerWork.chatAccess(subjectId, [
      chat,
    ]);
    return access.get(chatId) === "ordinary";
  }

  async start(scope: IScope, mode: "member" | "read" = "member") {
    const chat = await this.subject.modules.social.chat.findById({
      id: scope.chatId,
    });
    if (
      !chat ||
      !(
        await this.subject.customerWork.chatAccess(scope.subjectId, [chat])
      ).has(chat.id)
    ) {
      throw new Error("Not Found error. This chat is unavailable");
    }
    if (chat && chat.variant !== "default" && chat.variant !== "hidden") {
      return undefined;
    }
    if (chat?.variant === "default") {
      const history = await this.subject.repository.chatHistory(scope);
      if (history) {
        return history.after;
      }
      if (mode === "read" && (await this.canObserve(scope))) {
        return undefined;
      }
    }
    throw new Error("Not Found error. This chat is unavailable");
  }

  // Chat placement is server-owned. Message dates and action payloads can be
  // supplied by the caller, and adding a file must never move this boundary.
  async visible<T extends { id: string }>(
    scope: IScope,
    after: Date | undefined,
    messages: T[],
  ) {
    if (!messages.length) return messages;
    const chat = await this.subject.modules.social.chat.findById({
      id: scope.chatId,
    });
    if (!chat) {
      return [];
    }
    const access = (
      await this.subject.customerWork.chatAccess(scope.subjectId, [chat])
    ).get(chat.id);
    if (!access) {
      return [];
    }
    const exact =
      access === "ordinary" &&
      chat.variant !== PLACED_ORDER_SUPPORT_CHAT_VARIANT;
    if (exact) {
      const allowed = await this.subject.repository.readableChatMessageIds(
        scope,
        messages.map(({ id }) => id),
        after,
      );
      return messages.filter(({ id }) => allowed.has(id));
    }
    if (!exact && !after) {
      return messages;
    }
    const links = await this.subject.modules.social.chatsToMessages.find({
      params: {
        filters: {
          and: [
            { column: "chatId", method: "eq", value: scope.chatId },
            {
              column: "messageId",
              method: "inArray",
              value: messages.map(({ id }) => id),
            },
          ],
        },
      },
    });
    const candidates = links.filter(
      (link) =>
        !after || (link.variant === "default" && link.createdAt > after),
    );
    const allowed = new Set<string>();
    for (const link of candidates) {
      allowed.add(link.messageId);
    }
    return messages.filter(({ id }) => allowed.has(id));
  }

  async assertReadable(scope: IScope, messageId: string) {
    const after = await this.start(scope);
    const visible = await this.visible(scope, after, [{ id: messageId }]);
    if (!visible.length) {
      throw new Error(
        "Not Found error. The message is unavailable in this chat",
      );
    }
  }

  async actions(scope: IScope, actions: Action[]) {
    const after = await this.start(scope);
    // Edits and deletions can carry a copy of an earlier message, even after
    // that message has disappeared. Only expose events tied to visible rows.
    const candidates = actions.filter(
      (action) => !after || action.createdAt > after,
    );
    const reference = ({ payload }: Action) =>
      payload?.message?.id ?? payload?.messageId ?? payload?.triggerMessageId;
    const messages = candidates.flatMap((action) => {
      const id = reference(action);
      return typeof id === "string" && UUID_VALUE_REGEX.test(id)
        ? [{ id }]
        : [];
    });
    const visible = await this.visible(scope, after, messages);
    const ids = new Set(visible.map(({ id }) => id));
    return candidates.filter(
      (action) =>
        action.variant === "typing" ||
        ids.has(reference(action)) ||
        (!after && reference(action) === undefined),
    );
  }
}
