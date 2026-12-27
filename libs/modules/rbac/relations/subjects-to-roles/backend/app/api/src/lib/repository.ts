import { sql, eq } from "drizzle-orm";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  withConsistencyDatabase,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-roles/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async storedAssignments(by: { subjectId: string } | { roleId: string }) {
    const [column, value] = Object.entries(by)[0];
    await trackRepositoryRead(Table, this.db, {
      and: [{ column, method: "eq", value }],
    });
    return this.db
      .select()
      .from(Table)
      .where(
        "subjectId" in by
          ? eq(Table.subjectId, by.subjectId)
          : eq(Table.roleId, by.roleId),
      );
  }

  withSubjectGrantTransaction<T>(
    subjectId: string,
    operation: () => Promise<T>,
  ): Promise<T> {
    return this.db.transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtext(${`rbac.order-delivery.subject:${subjectId}`}))`,
        );
        await trackRepositoryRead(Table, tx, {
          and: [{ column: "subjectId", method: "eq", value: subjectId }],
        });
        await tx
          .select({ id: Table.id })
          .from(Table)
          .where(eq(Table.subjectId, subjectId))
          .for("update");
        return operation();
      }),
    );
  }
}
