import { createService as createChatThreads } from "@sps/social/relations/chats-to-threads/backend/app/api/src/lib/bootstrap";
import { createService as createTasks } from "@sps/crm/models/task/backend/app/api/src/lib/bootstrap";
import { and, asc, desc, eq, inArray, isNotNull, ne } from "drizzle-orm";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/social/relations/threads-to-crm-module-tasks/backend/repository/database";

interface IChannelScope {
  taskId?: string;
  threadIds?: string[];
  chatId?: string;
  chatIds?: string[];
}

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  channels(scope: IChannelScope) {
    return this.placements(scope, false);
  }

  // A closed work conversation must never fall back to personal chat delivery.
  channelBindings(scope: IChannelScope) {
    return this.placements(scope, true);
  }

  private async placements(
    scope: IChannelScope,
    historical: boolean,
  ): Promise<(typeof Table.$inferSelect & { chatId: string })[]> {
    if (scope.threadIds?.length === 0 || scope.chatIds?.length === 0) return [];
    const links = this.readProjection("work_links");
    const chats = createChatThreads(this.appAssembly).readProjection(
      "work_threads",
    );
    const tasks = createTasks(this.appAssembly);
    const owners = tasks.taskHistoryProjection("work_owners");
    const visible = tasks.readProjection("work_visible");
    const threads = scope.threadIds
      ? {
          and: [
            {
              column: "threadId",
              method: "inArray" as const,
              value: scope.threadIds,
            },
          ],
        }
      : undefined;
    await links.track(
      scope.taskId
        ? {
            and: [
              { column: "crmModuleTaskId", method: "eq", value: scope.taskId },
            ],
          }
        : (threads ?? {}),
    );
    await chats.track(
      threads ??
        (scope.chatId
          ? { and: [{ column: "chatId", method: "eq", value: scope.chatId }] }
          : scope.chatIds
            ? {
                and: [
                  { column: "chatId", method: "inArray", value: scope.chatIds },
                ],
              }
            : {}),
    );
    await owners.track(
      scope.taskId
        ? { and: [{ column: "id", method: "eq", value: scope.taskId }] }
        : {},
    );
    await visible.track(
      scope.taskId
        ? { and: [{ column: "id", method: "eq", value: scope.taskId }] }
        : {},
    );
    const link = links.records;
    const chat = chats.records;
    const task = owners.records;
    return this.readQueries
      .select({
        id: link.id,
        createdAt: link.createdAt,
        updatedAt: link.updatedAt,
        variant: link.variant,
        orderIndex: link.orderIndex,
        className: link.className,
        chatId: chat.chatId,
        crmModuleTaskId: link.crmModuleTaskId,
        deletedAt: link.deletedAt,
        threadId: link.threadId,
      })
      .from(link)
      .innerJoin(chat, eq(chat.threadId, link.threadId))
      .innerJoin(task, eq(task.id, link.crmModuleTaskId))
      .leftJoin(visible.records, eq(visible.records.id, task.id))
      .where(
        and(
          historical ? undefined : isNotNull(visible.records.id),
          ne(chat.variant, "order-support"),
          ne(link.variant, "employee-training"),
          scope.chatIds ? inArray(chat.chatId, scope.chatIds) : undefined,
          scope.taskId ? eq(link.crmModuleTaskId, scope.taskId) : undefined,
          scope.threadIds ? inArray(chat.threadId, scope.threadIds) : undefined,
          scope.chatId ? eq(chat.chatId, scope.chatId) : undefined,
        ),
      )
      .orderBy(
        desc(eq(chat.variant, "default")),
        asc(chat.orderIndex),
        asc(chat.createdAt),
        asc(chat.id),
      );
  }

  async forThread(threadId: string, chatId?: string) {
    const rows = await this.channelBindings({ threadIds: [threadId], chatId });
    if (rows.length > 1) {
      throw new Error(
        "Conflict error. More than one task owns this conversation",
      );
    }
    return rows[0];
  }
}
