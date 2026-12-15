import type { SubjectServiceDependencies } from "../../index";
import { UUID_VALUE_REGEX } from "@sps/shared-utils";
import type { IModel as Action } from "@sps/social/models/action/sdk/model";

interface IScope {
  subjectId: string;
  profileId?: string;
  chatId: string;
}

export class Service {
  constructor(
    protected readonly subject: SubjectServiceDependencies<"repository">,
  ) {}

  async start(scope: IScope) {
    const chat = await this.subject.modules.social.chat.findById({
      id: scope.chatId,
    });
    if (chat && chat.variant !== "default" && chat.variant !== "hidden")
      return undefined;
    const history =
      chat?.variant === "default"
        ? await this.subject.repository.chatHistory(scope)
        : null;
    if (!history) throw new Error("Not Found error. This chat is unavailable");
    return history.after;
  }

  // Chat placement is server-owned. Message dates and action payloads can be
  // supplied by the caller, and adding a file must never move this boundary.
  async visible<T extends { id: string }>(
    chatId: string,
    after: Date | undefined,
    messages: T[],
  ) {
    if (!after || !messages.length) return messages;
    const links = await this.subject.modules.social.chatsToMessages.find({
      params: {
        filters: {
          and: [
            { column: "chatId", method: "eq", value: chatId },
            {
              column: "messageId",
              method: "inArray",
              value: messages.map(({ id }) => id),
            },
          ],
        },
      },
    });
    const allowed = new Set(
      links
        .filter((link) => link.variant === "default" && link.createdAt > after)
        .map((link) => link.messageId),
    );
    return messages.filter(({ id }) => allowed.has(id));
  }

  async assertReadable(scope: IScope, messageId: string) {
    const after = await this.start(scope);
    const visible = await this.visible(scope.chatId, after, [
      { id: messageId },
    ]);
    if (!visible.length) {
      throw new Error(
        "Not Found error. The message is unavailable in this chat",
      );
    }
  }

  async actions(scope: IScope, actions: Action[]) {
    const after = await this.start(scope);
    if (!after) return actions;
    // Edits and deletions can carry a copy of an earlier message, even after
    // that message has disappeared. Only expose events tied to visible rows.
    const candidates = actions.filter((action) => action.createdAt > after);
    const reference = ({ payload }: Action) =>
      payload?.message?.id ?? payload?.messageId ?? payload?.triggerMessageId;
    const messages = candidates.flatMap((action) => {
      const id = reference(action);
      return typeof id === "string" && UUID_VALUE_REGEX.test(id)
        ? [{ id }]
        : [];
    });
    const visible = await this.visible(scope.chatId, after, messages);
    const ids = new Set(visible.map(({ id }) => id));
    return candidates.filter(
      (action) => action.variant === "typing" || ids.has(reference(action)),
    );
  }
}
