import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  registerRecordOwner,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/social/models/chat/backend/repository/database";
import { and, eq, inArray, ne, notInArray } from "drizzle-orm";
import { Table as Message } from "@sps/social/models/message/backend/repository/database";
import { Table as ChatMessage } from "@sps/social/relations/chats-to-messages/backend/repository/database";
import { Table as SocialThread } from "@sps/social/models/thread/backend/repository/database";
import { Table as ChatThread } from "@sps/social/relations/chats-to-threads/backend/repository/database";
import { Table as SocialAction } from "@sps/social/models/action/backend/repository/database";
import { Table as ChatAction } from "@sps/social/relations/chats-to-actions/backend/repository/database";
import { Table as ThreadMessage } from "@sps/social/relations/threads-to-messages/backend/repository/database";
import { Table as ThreadAction } from "@sps/social/relations/threads-to-actions/backend/repository/database";
import { Table as ChatFile } from "@sps/social/relations/chats-to-file-storage-module-files/backend/repository/database";
import { Table as MessageFile } from "@sps/social/relations/messages-to-file-storage-module-files/backend/repository/database";

registerRecordOwner(
  Message,
  ChatMessage,
  ChatMessage.messageId,
  Table,
  ChatMessage.chatId,
);
registerRecordOwner(
  SocialThread,
  ChatThread,
  ChatThread.threadId,
  Table,
  ChatThread.chatId,
);
registerRecordOwner(
  SocialAction,
  ChatAction,
  ChatAction.actionId,
  Table,
  ChatAction.chatId,
);

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  // The shared lifecycle has locked the deleted Chat. Include hidden placements
  // here: another chat must be able to recover its contents on restore.
  async lockExclusiveContents(chatId: string) {
    this.requireDestroying(chatId);
    const owned = async (
      placement: typeof ChatMessage | typeof ChatAction | typeof ChatThread,
      key:
        | typeof ChatMessage.messageId
        | typeof ChatAction.actionId
        | typeof ChatThread.threadId,
      target: typeof Message | typeof SocialAction | typeof SocialThread,
    ) => {
      await trackRepositoryRead(placement, this.db, {
        and: [{ column: "chatId", method: "eq", value: chatId }],
      });
      const links = await this.db
        .select({ id: key })
        .from(placement)
        .where(eq(placement.chatId, chatId))
        .for("update");
      const ids = [...new Set(links.map(({ id }) => id))];
      if (!ids.length) {
        return [];
      }
      await trackRepositoryRead(target, this.db, {
        and: [{ column: "id", method: "inArray", value: ids }],
      });
      // Lock each target before checking the other placements. A concurrent
      // attach takes a conflicting key-share lock and must see the final state.
      await this.db
        .select({ id: target.id })
        .from(target)
        .where(inArray(target.id, ids))
        .orderBy(target.id)
        .for("update");
      await trackRepositoryRead(placement, this.db);
      const shared = await this.db
        .select({ id: key })
        .from(placement)
        .where(and(inArray(key, ids), ne(placement.chatId, chatId)));
      const retained = new Set(shared.map(({ id }) => id));
      return ids.filter((id) => !retained.has(id));
    };
    const threads = await owned(ChatThread, ChatThread.threadId, SocialThread);
    const messages = await owned(ChatMessage, ChatMessage.messageId, Message);
    const actions = await owned(ChatAction, ChatAction.actionId, SocialAction);
    const outside = async (
      placement: typeof ThreadMessage | typeof ThreadAction,
      key: typeof ThreadMessage.messageId | typeof ThreadAction.actionId,
      ids: string[],
    ) => {
      if (!ids.length) {
        return;
      }
      await trackRepositoryRead(placement, this.db);
      const [other] = await this.db
        .select({ id: placement.id })
        .from(placement)
        .where(and(inArray(key, ids), notInArray(placement.threadId, threads)))
        .limit(1);
      if (other) {
        throw new Error(
          "Conflict error. Another thread still uses this chat's contents",
        );
      }
    };
    await outside(ThreadMessage, ThreadMessage.messageId, messages);
    await outside(ThreadAction, ThreadAction.actionId, actions);
    return { threads, messages, actions };
  }

  async detachFiles(chatId: string, messages: string[]) {
    this.requireDestroying(chatId);
    // Detach the chat's files before checking remaining references. The FK
    // would otherwise remove these links only after the cleanup hook.
    const files = await this.db
      .delete(ChatFile)
      .where(eq(ChatFile.chatId, chatId))
      .returning({
        id: ChatFile.id,
        fileId: ChatFile.fileStorageModuleFileId,
        variant: ChatFile.variant,
      });
    if (messages.length) {
      await trackRepositoryRead(MessageFile, this.db, {
        and: [{ column: "messageId", method: "inArray", value: messages }],
      });
    }
    const attachments = messages.length
      ? await this.db
          .select({ fileId: MessageFile.fileStorageModuleFileId })
          .from(MessageFile)
          .where(
            and(
              inArray(MessageFile.messageId, messages),
              eq(MessageFile.variant, "chat-attachment"),
            ),
          )
          .for("update")
      : [];
    return {
      placementIds: files.map(({ id }) => id),
      privateFiles: [
        ...files
          .filter((row) => row.variant === "cover")
          .map(({ fileId }) => ({ id: fileId, variant: "chat-cover" })),
        ...attachments.map(({ fileId }) => ({
          id: fileId,
          variant: "chat-attachment",
        })),
      ],
    };
  }
}
