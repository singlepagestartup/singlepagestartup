import { Repository as RoleRepository } from "@sps/rbac/models/role/backend/app/api/src/lib/repository";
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
  protected override async selectDumpRecords(
    rows: (typeof Table.$inferSelect)[],
  ) {
    const localRoles = await RoleRepository.installationRoleIds(this.db);
    return rows.filter((row) => !localRoles.has(row.roleId));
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
