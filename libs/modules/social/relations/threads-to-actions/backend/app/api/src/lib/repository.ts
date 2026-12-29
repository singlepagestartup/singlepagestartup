import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { sql } from "drizzle-orm";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/social/relations/threads-to-actions/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async lockTyping(threadId: string, profileId: string) {
    await this.db.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${"social.typing:" + threadId}), hashtext(${profileId}))`,
    );
  }
}
