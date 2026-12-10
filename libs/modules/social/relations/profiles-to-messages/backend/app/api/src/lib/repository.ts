import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/social/relations/profiles-to-messages/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async markRead(input: { profileId: string; messageId: string }) {
    await this.db
      .insert(Table)
      .values({ ...input, variant: "read", isRead: true })
      .onConflictDoNothing();
  }
}
