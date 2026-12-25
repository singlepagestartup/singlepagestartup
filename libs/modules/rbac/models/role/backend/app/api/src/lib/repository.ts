import { generatedRoleOwner } from "@sps/backend-utils";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { Table as RoleProduct } from "@sps/rbac/relations/roles-to-ecommerce-module-products/backend/repository/database";
import { Table as RoleGrant } from "@sps/rbac/relations/roles-to-permissions/backend/repository/database";
import { and, eq, inArray, like } from "drizzle-orm";
import {
  activeRecord,
  DatabaseRepository,
  recordTableForRoute,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/role/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async generatedRoleCandidates(ownerId: string) {
    await trackRepositoryRead(Table, this.db);
    return this.db
      .select({
        id: Table.id,
        slug: Table.slug,
        registration: Table.availableOnRegistration,
      })
      .from(Table)
      .where(like(Table.slug, "%" + ownerId + "%"))
      .orderBy(Table.id)
      .for("update");
  }

  async hasStoredAssignments(id: string) {
    for (const link of [RoleGrant, RoleProduct]) {
      await trackRepositoryRead(link, this.db, {
        and: [{ column: "roleId", method: "eq", value: id }],
      });
      if (await this.db.$count(link, eq(link.roleId, id))) return true;
    }
    return false;
  }

  async activeIds(resource: string, ids: string[]) {
    const target = recordTableForRoute(resource);
    if (!target || !ids.length) return [];
    await trackRepositoryRead(target, this.db, {
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    const rows = await this.db
      .select({ id: target.id })
      .from(target)
      .where(and(inArray(target.id, ids), activeRecord(target)));
    return rows.map(({ id }) => String(id));
  }

  protected override async prepareSeedRecord(data: Record<string, any>) {
    const target = generatedRoleOwner(data.slug);
    if (!target) {
      if (data.variant === "personal")
        throw new Error("Conflict error. Unknown personal role owner");
      return data;
    }
    const table = recordTableForRoute(target.route);
    const local = table && (await this.seedLocalId(table, target.id));
    if (!local)
      throw new Error(
        "Conflict error. Missing generated role owner for " + target.route,
      );
    return {
      ...data,
      slug: data.slug.replace(target.id, local),
      title: data.title.replace(target.id, local),
    };
  }
}
