import "reflect-metadata";
import { and, eq, inArray, sql } from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";

import {
  DatabaseRepository,
  activeRecord,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-ecommerce-module-stores/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async lockMemberships(actorId: string, ids: string[]) {
    if (!ids.length) {
      return [];
    }
    await this.trackRead({
      and: [
        { column: "ecommerceModuleStoreId", method: "inArray", value: ids },
      ],
    });
    return this.db
      .select({ id: Table.id })
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          eq(Table.subjectId, actorId),
          inArray(Table.ecommerceModuleStoreId, ids),
        ),
      )
      .orderBy(Table.id)
      .for("share");
  }

  withAssistantLock<T>(
    storeId: string,
    customerId: string,
    operation: () => Promise<T>,
  ) {
    return withConsistencyTransaction(this.db, async () => {
      await this.db.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${"assistant:" + storeId + ":" + customerId}, 0))`,
      );
      return operation();
    });
  }
}
