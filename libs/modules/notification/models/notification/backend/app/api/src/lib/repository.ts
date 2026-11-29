import "reflect-metadata";
import { and, eq, or, sql } from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/notification/models/notification/backend/repository/database";
import { telegramNotificationReplyIdsKey } from "@sps/notification/models/notification/sdk/model";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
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
  async findTelegramReplyDelivery(input: {
    recipient: string;
    messageId: string;
  }) {
    const replyIds = sql`${Table.data}->${telegramNotificationReplyIdsKey}::text`;
    const deliveries = await this.db
      .select()
      .from(Table)
      .where(
        and(
          eq(Table.reciever, input.recipient),
          eq(Table.status, "sent"),
          or(
            eq(Table.sourceSystemId, input.messageId),
            sql`jsonb_typeof(${replyIds}) = 'array' AND (${replyIds}) ? ${input.messageId}`,
          ),
        ),
      )
      .limit(2);
    if (deliveries.length === 1) {
      return deliveries[0];
    }
    return;
  }
}
