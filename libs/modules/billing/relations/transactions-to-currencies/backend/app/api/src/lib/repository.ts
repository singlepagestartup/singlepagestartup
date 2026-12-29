import "reflect-metadata";
import { and, inArray, isNull } from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/billing/relations/transactions-to-currencies/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override get readScope() {
    return this.visibleEndpoint(Table.transactionId);
  }

  insertJournalLink(data: typeof Table.$inferInsert) {
    return this.insertLinked(data, [Table.transactionId]);
  }

  async journalLinks(ids: string[]) {
    if (!ids.length) return [];
    await this.trackRead({
      and: [{ column: "transactionId", method: "inArray", value: ids }],
    });
    return this.db
      .select()
      .from(Table)
      .where(and(isNull(Table.deletedAt), inArray(Table.transactionId, ids)));
  }
}
