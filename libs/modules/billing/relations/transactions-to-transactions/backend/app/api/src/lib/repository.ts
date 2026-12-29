import "reflect-metadata";
import { and, inArray, isNull, notInArray } from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/billing/relations/transactions-to-transactions/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override get readScope() {
    return notInArray(Table.variant, ["origin", "fulfilment"]);
  }

  insertJournalLink(data: typeof Table.$inferInsert) {
    return this.insertLinked(data, [
      Table.sourceTransactionId,
      Table.targetTransactionId,
    ]);
  }

  async journalLinks(ids: string[]) {
    if (!ids.length) return [];
    await this.trackRead({
      and: [{ column: "targetTransactionId", method: "inArray", value: ids }],
    });
    return this.db
      .select()
      .from(Table)
      .where(
        and(
          isNull(Table.deletedAt),
          inArray(Table.targetTransactionId, ids),
          inArray(Table.variant, ["origin", "fulfilment"]),
        ),
      );
  }
}
