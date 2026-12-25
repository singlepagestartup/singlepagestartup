import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  registerRecordOwner,
} from "@sps/shared-backend-api";
import { Table } from "@sps/social/models/chat/backend/repository/database";
import { Table as Message } from "@sps/social/models/message/backend/repository/database";
import { Table as ChatMessage } from "@sps/social/relations/chats-to-messages/backend/repository/database";
import { Table as SocialThread } from "@sps/social/models/thread/backend/repository/database";
import { Table as ChatThread } from "@sps/social/relations/chats-to-threads/backend/repository/database";
import { Table as SocialAction } from "@sps/social/models/action/backend/repository/database";
import { Table as ChatAction } from "@sps/social/relations/chats-to-actions/backend/repository/database";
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
export class Repository extends DatabaseRepository<typeof Table> {}
