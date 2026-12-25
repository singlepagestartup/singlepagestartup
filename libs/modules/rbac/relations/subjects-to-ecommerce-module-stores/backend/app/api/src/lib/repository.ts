import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { and, eq, sql } from "drizzle-orm";
import {
  activeRecord,
  DatabaseRepository,
  trackRepositoryRead,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-ecommerce-module-stores/backend/repository/database";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (record.variant === "assistant") {
      throw new Error(
        "Forbidden error. Store assistants are managed by customer work",
      );
    }
  }

  async humanOwner(storeId: string) {
    await this.trackRead({
      and: [{ column: "ecommerceModuleStoreId", method: "eq", value: storeId }],
    });
    const [owner] = await this.db
      .select({ subjectId: Table.subjectId, variant: Subject.variant })
      .from(Table)
      .innerJoin(
        Subject,
        and(activeRecord(Subject), eq(Subject.id, Table.subjectId)),
      )
      .where(
        and(
          activeRecord(Table),
          eq(Table.ecommerceModuleStoreId, storeId),
          eq(Table.variant, "owner"),
        ),
      );
    if (owner) {
      await trackRepositoryRead(Subject, this.db, {
        and: [{ column: "id", method: "eq", value: owner.subjectId }],
      });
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
