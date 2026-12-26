import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { sql } from "drizzle-orm";
import { DatabaseRepository } from "@sps/shared-backend-api";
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
}
