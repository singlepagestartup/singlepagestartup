import "reflect-metadata";
import { and, eq, lt, ne, or, sql } from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import { activeRecord, DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/notification/models/notification/backend/repository/database";
import { telegramNotificationReplyIdsKey } from "@sps/notification/models/notification/sdk/model";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async expiredDeliveryIds(before: Date) {
    await this.trackRead({
      and: [{ column: "createdAt", method: "lt", value: before.toISOString() }],
    });
    return this.db
      .select({ id: Table.id })
      .from(Table)
      .where(
        and(
          lt(Table.createdAt, before),
          ne(Table.status, "requires_reconciliation"),
          or(ne(Table.variant, "in-app"), ne(Table.status, "new")),
        ),
      );
  }

  withDeliveryLock<T>(id: string, operation: () => Promise<T>) {
    return this.inTransaction(async () => {
      await this.db.execute(
        sql`SELECT pg_advisory_xact_lock(hashtextextended(${"notification-delivery:" + id}, 0))`,
      );
      return operation();
    });
  }

  // Internal delivery uses a stable UUID for idempotency. Public CRUD creation
  // continues to generate IDs and cannot choose another notification's key.
  async createDelivery(data: typeof Table.$inferInsert) {
    const [created] = await this.db
      .insert(Table)
      .values(data)
      .onConflictDoNothing({ target: Table.id })
      .returning();
    if (created) {
      return created;
    }
    return this.findFirstByField("id", data.id);
  }
  async findTelegramDeliveryCandidates(input: {
    status: string;
    limit: number;
    recipient: string;
    messageId: string;
  }) {
    await this.trackRead();
    const replyIds = sql`${Table.data}->${telegramNotificationReplyIdsKey}::text`;
    return this.db
      .select()
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          eq(Table.reciever, input.recipient),
          eq(Table.status, input.status),
          or(
            eq(Table.sourceSystemId, input.messageId),
            sql`jsonb_typeof(${replyIds}) = 'array' AND (${replyIds}) ? ${input.messageId}`,
          ),
        ),
      )
      .limit(input.limit);
  }
}
