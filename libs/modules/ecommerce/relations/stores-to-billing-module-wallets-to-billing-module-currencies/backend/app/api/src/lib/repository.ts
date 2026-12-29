import "reflect-metadata";
import { and, inArray } from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository, activeRecord } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/stores-to-billing-module-wallets-to-billing-module-currencies/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async lockCurrencies(ids: string[]) {
    if (!ids.length) {
      return [];
    }
    await this.trackRead({
      and: [
        {
          column: "storesToBillingModuleWalletsId",
          method: "inArray",
          value: ids,
        },
      ],
    });
    return this.db
      .select({ id: Table.id })
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          inArray(Table.storesToBillingModuleWalletsId, ids),
        ),
      )
      .orderBy(Table.id)
      .for("share");
  }
}
