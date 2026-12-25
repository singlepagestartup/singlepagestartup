import { Table as ProductRole } from "@sps/rbac/relations/roles-to-ecommerce-module-products/backend/repository/database";
import { Table as Role } from "@sps/rbac/models/role/backend/repository/database";
import { sql, eq, and, isNull } from "drizzle-orm";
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
  async roleAssignmentState(roleId: string) {
    const roleFilter = {
      and: [{ column: "roleId", method: "eq", value: roleId }],
    };
    await trackRepositoryRead(ProductRole, this.db, roleFilter, {
      endpoints: false,
    });
    const [entitlement] = await this.db
      .select({ id: ProductRole.id })
      .from(ProductRole)
      .where(eq(ProductRole.roleId, roleId))
      .limit(1);
    await trackRepositoryRead(Role, this.db, {
      and: [{ column: "id", method: "eq", value: roleId }],
    });
    const [role] = await this.db
      .select({ variant: Role.variant })
      .from(Role)
      .where(eq(Role.id, roleId))
      .for("update");
    await trackRepositoryRead(Table, this.db, roleFilter, { endpoints: false });
    const [assigned] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(and(isNull(Table.deletedAt), eq(Table.roleId, roleId)))
      .limit(1);
    return {
      variant: role?.variant,
      entitlement: Boolean(entitlement),
      assigned: Boolean(assigned),
    };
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
