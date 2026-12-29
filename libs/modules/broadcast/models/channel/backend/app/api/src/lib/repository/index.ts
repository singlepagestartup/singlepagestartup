import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { TransactionRollbackError, and, eq, sql } from "drizzle-orm";
import {
  DatabaseRepository,
  activeRecord,
  withConsistencyDatabase,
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
  async withPublicationLock(
    channelId: string,
    publish: () => Promise<boolean>,
  ) {
    try {
      return await this.db.transaction(async (tx) => {
        // Serialize publication with reservation before inserting a payload.
        // Duplicate inserts otherwise hold a new message's capture locks while
        // waiting for the relation that a running consumer is checkpointing.
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtext('sps.broadcast.delivery'), hashtext(${channelId}))`,
        );
        return withConsistencyDatabase(tx, async () => {
          await this.trackRead({
            and: [{ column: "id", method: "eq", value: channelId }],
          });
          const [channel] = await tx
            .select({ id: Table.id })
            .from(Table)
            .where(
              and(eq(Table.id, channelId), activeRecord(Table), this.readScope),
            )
            .for("share");
          if (!channel) {
            throw new Error("Conflict error. Channel unavailable");
          }
          const inserted = await publish();
          if (!inserted) tx.rollback();
          return true;
        });
      });
    } catch (error) {
      if (error instanceof TransactionRollbackError) {
        return false;
      }
      throw error;
    }
  }

  async withDeliveryQueue<T>(
    channelId: string,
    work: (now: Date) => Promise<T>,
  ) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.execute<{ locked: boolean; millis: number }>(
        sql`select pg_try_advisory_xact_lock(hashtext('sps.broadcast.delivery'), hashtext(${channelId})) as locked,
        extract(epoch from clock_timestamp()) * 1000 as millis`,
      );
      if (!row.locked) {
        return;
      }
      return withConsistencyDatabase(tx, () =>
        work(new Date(Number(row.millis))),
      );
    });
  }
}
