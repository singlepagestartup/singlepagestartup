import "reflect-metadata";
import { and, inArray, isNull, notInArray } from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/billing/relations/transactions-to-wallets/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override get readScope() {
    return notInArray(Table.variant, ["plan-sender", "plan-recipient"]);
  }

  insertPlanParty(
    transactionId: string,
    walletId: string,
    variant: "plan-sender" | "plan-recipient",
  ) {
    return this.insertLinked({ transactionId, walletId, variant }, [
      Table.transactionId,
    ]);
  }

  async planParties(ids: string[]) {
    if (!ids.length) return [];
    await this.trackRead({
      and: [{ column: "transactionId", method: "inArray", value: ids }],
    });
    return this.db
      .select()
      .from(Table)
      .where(
        and(
          isNull(Table.deletedAt),
          inArray(Table.transactionId, ids),
          inArray(Table.variant, ["plan-sender", "plan-recipient"]),
        ),
      );
  }
}
