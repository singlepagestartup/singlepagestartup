import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { and, eq, ne, sql, isNull, inArray } from "drizzle-orm";
import {
  registerLinkScope,
  DatabaseRepository,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/billing/models/transaction/backend/repository/database";

const paymentScope = ne(Table.kind, "entry");
registerLinkScope(Table, paymentScope);

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override get readScope() {
    return paymentScope;
  }

  async entries(ids: string[]) {
    if (!ids.length) return [];
    await this.trackRead({
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    return this.db
      .select()
      .from(Table)
      .where(
        and(
          isNull(Table.deletedAt),
          eq(Table.kind, "entry"),
          inArray(Table.id, ids),
        ),
      );
  }

  async finishPlan(id: string, state: "done" | "cancelled") {
    const [row] = await this.db
      .update(Table)
      .set({ state, updatedAt: new Date() })
      .where(
        and(
          eq(Table.id, id),
          eq(Table.kind, "entry"),
          eq(Table.state, "planned"),
          isNull(Table.deletedAt),
        ),
      )
      .returning({ id: Table.id });
    if (!row) throw new Error("Conflict error. Plan is no longer open");
  }

  atomic<T>(run: () => Promise<T>) {
    return withConsistencyTransaction(this.db, run);
  }

  async lockOperation(
    senderWalletId: string,
    operationType: string,
    key: string,
  ) {
    await this.db.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${JSON.stringify(["billing.wallet-operation", senderWalletId, operationType, key])},0))`,
    );
  }
}
