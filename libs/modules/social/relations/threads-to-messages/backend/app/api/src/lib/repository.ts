import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { and, desc, eq, max, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import {
  activeRecord,
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/social/relations/threads-to-messages/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async append(
    data: Pick<
      typeof Table.$inferInsert,
      "threadId" | "messageId" | "createdAt"
    >,
  ) {
    await this.trackRead({
      and: [{ column: "threadId", method: "eq", value: data.threadId }],
    });
    const [last] = await this.db
      .select({ index: max(Table.orderIndex) })
      .from(Table)
      .where(eq(Table.threadId, data.threadId));
    return this.insert({
      ...data,
      orderIndex: (last.index ?? 0) + 1,
    });
  }

  async recentThrough(threadId: string, placementId: string, limit: number) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "threadId", method: "eq", value: threadId }],
    });
    const anchor = alias(Table, "anchor");
    const boundary = this.db
      .select({
        orderIndex: anchor.orderIndex,
        createdAt: anchor.createdAt,
        id: anchor.id,
      })
      .from(anchor)
      .where(
        and(
          activeRecord(anchor),
          eq(anchor.id, placementId),
          eq(anchor.threadId, threadId),
        ),
      );
    return this.db
      .select()
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          eq(Table.threadId, threadId),
          sql`(${Table.orderIndex}, ${Table.createdAt}, ${Table.id}) <= ${boundary}`,
        ),
      )
      .orderBy(desc(Table.orderIndex), desc(Table.createdAt), desc(Table.id))
      .limit(limit);
  }
}
