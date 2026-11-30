import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/social/models/message/backend/repository/database";
import { and, eq } from "drizzle-orm";

type Message = typeof Table.$inferSelect;

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async updateWorkReplyActions(
    id: string,
    key: string,
    data: Pick<Message, "metadata"> & Partial<Pick<Message, "interaction">>,
  ) {
    const [reply] = await this.db
      .update(Table)
      .set({ ...data, updatedAt: new Date() })
      .where(
        and(
          eq(Table.id, id),
          eq(Table.variant, "customer-work"),
          eq(Table.workReplyKey, key),
        ),
      )
      .returning({ id: Table.id });
    if (!reply) {
      throw new Error("Conflict error. The work reply is unavailable");
    }
  }

  async bindWorkReply(
    id: string,
    key: string,
    interaction?: (typeof Table.$inferSelect)["interaction"],
  ) {
    await this.db
      .update(Table)
      .set({ workReplyKey: key, updatedAt: new Date(), interaction })
      .where(eq(Table.id, id));
  }
}
