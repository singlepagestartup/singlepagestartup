import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { and, eq, sql } from "drizzle-orm";
import {
  activeRecord,
  DatabaseRepository,
  trackLinkedIds,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-ecommerce-module-stores/backend/repository/database";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async humanOwner(storeId: string) {
    await this.trackRead({
      and: [{ column: "ecommerceModuleStoreId", method: "eq", value: storeId }],
    });
    const scope = and(
      activeRecord(Table),
      eq(Table.ecommerceModuleStoreId, storeId),
      eq(Table.variant, "owner"),
    );
    await trackLinkedIds(this.db, Table, Table.subjectId, scope, Subject);
    const [owner] = await this.db
      .select({ subjectId: Table.subjectId, variant: Subject.variant })
      .from(Table)
      .innerJoin(
        Subject,
        and(activeRecord(Subject), eq(Subject.id, Table.subjectId)),
      )
      .where(scope);
    if (owner) {
      if (!["agent", "anonymous", "hidden"].includes(owner.variant)) {
        return owner.subjectId;
      }
    }
    return undefined;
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
