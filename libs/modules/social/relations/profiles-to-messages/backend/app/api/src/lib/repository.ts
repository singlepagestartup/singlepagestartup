import "reflect-metadata";
import { sql } from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/social/relations/profiles-to-messages/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    row: typeof Table.$inferSelect,
  ) {
    if (row.variant === "read" || row.isRead)
      throw new Error("Forbidden error. Use the chat read operation");
  }

  async markRead(input: { profileId: string; messageId: string }) {
    return this.inTransaction(async () => {
      await this.lockEndpoints(input);
      await this.db
        .insert(Table)
        .values({ ...input, variant: "read", isRead: true })
        .onConflictDoNothing({
          target: [Table.profileId, Table.messageId],
          where: sql`${Table.variant} = 'read' AND ${Table.deletedAt} IS NULL`,
        });
    });
  }
}
