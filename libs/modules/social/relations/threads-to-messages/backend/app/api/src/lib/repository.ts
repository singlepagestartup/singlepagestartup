import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { and, desc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import {
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/social/relations/threads-to-messages/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async recentThrough(threadId: string, placementId: string, limit: number) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "threadId", method: "eq", value: threadId }],
    });
    const anchor = alias(Table, "anchor");
    const timestampAndId = this.db
      .select({ createdAt: anchor.createdAt, id: anchor.id })
      .from(anchor)
      .where(and(eq(anchor.id, placementId), eq(anchor.threadId, threadId)));
    return this.db
      .select()
      .from(Table)
      .where(
        and(
          eq(Table.threadId, threadId),
          sql`(${Table.createdAt}, ${Table.id}) <= ${timestampAndId}`,
        ),
      )
      .orderBy(desc(Table.createdAt), desc(Table.id))
      .limit(limit);
  }
}
