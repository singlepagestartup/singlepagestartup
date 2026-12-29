import { Table as Task } from "@sps/crm/models/task/backend/repository/database";
import { Table as FunnelTask } from "@sps/crm/relations/funnels-to-tasks/backend/repository/database";
import { Table as TaskStage } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
import { storefrontConsultationPrefix } from "@sps/rbac/models/subject/sdk/model";
import { Table as Chat } from "@sps/social/models/chat/backend/repository/database";
import { Table as Message } from "@sps/social/models/message/backend/repository/database";
import { Table as Thread } from "@sps/social/models/thread/backend/repository/database";
import { Table as ThreadTask } from "@sps/social/relations/threads-to-crm-module-tasks/backend/repository/database";
import { Table as ChatThread } from "@sps/social/relations/chats-to-threads/backend/repository/database";
import { Table as ThreadMessage } from "@sps/social/relations/threads-to-messages/backend/repository/database";
import { consistencyContext } from "@sps/shared-backend-api";
import { and, eq, gte, inArray, like } from "drizzle-orm";

// CRM retains closed tasks. Remove only the new visitor's catalogue dialogue
// in the same transaction that checks the visitor and removes their account.
export async function cleanConsultations(customerId: string, started: Date) {
  const db = consistencyContext.getStore()?.database;
  if (!db) throw new Error("Missing browser cleanup transaction");
  const tasks = await db
    .select({ id: Task.id })
    .from(Task)
    .where(
      and(
        like(Task.openingKey, storefrontConsultationPrefix + customerId + ":%"),
        gte(Task.createdAt, started),
      ),
    );
  for (const { id } of tasks) {
    const chats = await db
      .selectDistinct({ id: Chat.id })
      .from(ThreadTask)
      .innerJoin(ChatThread, eq(ChatThread.threadId, ThreadTask.threadId))
      .innerJoin(Chat, eq(Chat.id, ChatThread.chatId))
      .where(
        and(eq(ThreadTask.crmModuleTaskId, id), gte(Chat.createdAt, started)),
      );
    for (const chat of chats) {
      if (
        (
          await db
            .selectDistinct({ id: ThreadTask.crmModuleTaskId })
            .from(ThreadTask)
            .innerJoin(ChatThread, eq(ChatThread.threadId, ThreadTask.threadId))
            .where(eq(ChatThread.chatId, chat.id))
        ).length !== 1
      )
        throw new Error("Cannot remove a shared consultation");
      const threads = await db
        .select({ id: Thread.id })
        .from(ChatThread)
        .innerJoin(Thread, eq(Thread.id, ChatThread.threadId))
        .where(
          and(eq(ChatThread.chatId, chat.id), gte(Thread.createdAt, started)),
        );
      for (const thread of threads) {
        const messages = db
          .select({ id: ThreadMessage.messageId })
          .from(ThreadMessage)
          .where(eq(ThreadMessage.threadId, thread.id));
        await db
          .delete(Message)
          .where(
            and(inArray(Message.id, messages), gte(Message.createdAt, started)),
          );
        await db.delete(Thread).where(eq(Thread.id, thread.id));
      }
      await db.delete(Chat).where(eq(Chat.id, chat.id));
    }
    await db.delete(TaskStage).where(eq(TaskStage.taskId, id));
    await db.delete(FunnelTask).where(eq(FunnelTask.taskId, id));
    await db.delete(Task).where(eq(Task.id, id));
  }
}
