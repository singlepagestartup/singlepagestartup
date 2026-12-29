import { getTableColumns, and, inArray, notInArray, isNull } from "drizzle-orm";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  type IReadProjection,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-billing-module-transactions/backend/repository/database";
@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override get readScope() {
    return notInArray(Table.variant, ["entry", "entry-command"]);
  }

  insertEntryLink(data: typeof Table.$inferInsert) {
    return this.insertLinked(data, [Table.transactionId]);
  }

  async entryLinks(ids: string[]) {
    if (!ids.length) return [];
    await this.trackRead({
      and: [{ column: "subjectId", method: "inArray", value: ids }],
    });
    return this.db
      .select({
        transactionId: Table.transactionId,
        variant: Table.variant,
        operationKey: Table.operationKey,
      })
      .from(Table)
      .where(
        and(
          isNull(Table.deletedAt),
          inArray(Table.subjectId, ids),
          inArray(Table.variant, ["entry", "entry-command"]),
        ),
      );
  }

  workReceiptProjection(alias: string) {
    return this.scopedProjection(
      alias,
      undefined,
      false,
      this.readScope,
      getTableColumns(this.Table),
    ) as unknown as IReadProjection<typeof Table.$inferSelect>;
  }
}
