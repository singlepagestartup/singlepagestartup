import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { and, eq, inArray, isNotNull, ne, notInArray, sql } from "drizzle-orm";
import { Table as Message } from "@sps/broadcast/models/message/backend/repository/database";
import { Table as ChannelMessage } from "@sps/broadcast/relations/channels-to-messages/backend/repository/database";
import {
  trackRepositoryRead,
  DatabaseRepository,
} from "@sps/shared-backend-api";
import { Table } from "@sps/broadcast/models/channel/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  withPushLock<T>(slug: string, operation: () => Promise<T>) {
    return this.inTransaction(async () => {
      await this.db.execute(
        sql`select pg_advisory_xact_lock(hashtext('sps.broadcast.push'), hashtext(${slug}))`,
      );
      return operation();
    });
  }

  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    channel: typeof Table.$inferSelect,
  ) {
    if (action !== "destroy") {
      return;
    }
    await trackRepositoryRead(ChannelMessage, this.db, undefined, {
      endpoints: false,
    });
    await trackRepositoryRead(Message, this.db);
    const owned = this.db
      .select({ id: ChannelMessage.messageId })
      .from(ChannelMessage)
      .where(
        and(
          eq(ChannelMessage.channelId, channel.id),
          isNotNull(ChannelMessage.deliveryKey),
        ),
      );
    const candidates = await this.db
      .select({ id: Message.id })
      .from(Message)
      .where(inArray(Message.id, owned))
      .orderBy(Message.id)
      .for("update");
    if (!candidates.length) return;
    const shared = this.db
      .select({ id: ChannelMessage.messageId })
      .from(ChannelMessage)
      .where(ne(ChannelMessage.channelId, channel.id));
    await this.db.delete(Message).where(
      and(
        inArray(
          Message.id,
          candidates.map((record) => record.id),
        ),
        notInArray(Message.id, shared),
      ),
    );
  }
}
