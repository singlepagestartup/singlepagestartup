import { Table as ProductRole } from "@sps/rbac/relations/roles-to-ecommerce-module-products/backend/repository/database";
import { Table as Role } from "@sps/rbac/models/role/backend/repository/database";
import { Repository as RoleRepository } from "@sps/rbac/models/role/backend/app/api/src/lib/repository";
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
  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (action !== "restore") {
      return;
    }
    const roleFilter = {
      and: [{ column: "roleId", method: "eq", value: record.roleId }],
    };
    await trackRepositoryRead(ProductRole, this.db, roleFilter, {
      endpoints: false,
    });
    const [entitlement] = await this.db
      .select({ id: ProductRole.id })
      .from(ProductRole)
      .where(eq(ProductRole.roleId, record.roleId))
      .limit(1);
    if (entitlement) {
      throw new Error(
        "Conflict error. A revoked product role must be granted by fulfillment",
      );
    }
    await trackRepositoryRead(Role, this.db, {
      and: [{ column: "id", method: "eq", value: record.roleId }],
    });
    const [role] = await this.db
      .select({ variant: Role.variant })
      .from(Role)
      .where(eq(Role.id, record.roleId))
      .for("update");
    if (role?.variant === "personal") {
      await trackRepositoryRead(Table, this.db, roleFilter, {
        endpoints: false,
      });
      const [assigned] = await this.db
        .select({ id: Table.id })
        .from(Table)
        .where(and(isNull(Table.deletedAt), eq(Table.roleId, record.roleId)))
        .limit(1);
      if (assigned) {
        throw new Error("Conflict error. Personal role already assigned");
      }
    }
  }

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
