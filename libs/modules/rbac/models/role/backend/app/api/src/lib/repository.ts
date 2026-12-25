import { generatedRoleOwner } from "@sps/backend-utils";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { Table as RoleProduct } from "@sps/rbac/relations/roles-to-ecommerce-module-products/backend/repository/database";
import { Table as RoleGrant } from "@sps/rbac/relations/roles-to-permissions/backend/repository/database";
import { and, eq, inArray, isNull, like } from "drizzle-orm";
import {
  activeRecord,
  DatabaseRepository,
  recordTableForRoute,
  trackRepositoryRead,
  type ISeedResult,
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
      await trackRepositoryRead(
        link,
        this.db,
        { and: [{ column: "roleId", method: "eq", value: id }] },
        { endpoints: false },
      );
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

  /** A hidden role or grant still restricts a permission. */
  static async permissionAudience(db: Repository["db"]) {
    const audience = new Map<string, number>();
    await trackRepositoryRead(RoleGrant, db, undefined, { endpoints: false });
    const bindings = await db
      .select({ id: RoleGrant.permissionId })
      .from(RoleGrant);
    for (const { id } of bindings)
      audience.set(id, (audience.get(id) ?? 0) + 1);
    return audience;
  }

  static async validatePermissionAudience(
    db: Repository["db"],
    seeds: ISeedResult[],
  ) {
    const entries = (name: string) =>
      seeds.find((item) => item.module === "rbac" && item.name === name)
        ?.seeds ?? [];
    const permissions = entries("permission");
    const assignments = new Map(
      permissions.map((row) => [row.dump.id, row.new.id]),
    );
    const roles = new Map(entries("role").map((row) => [row.dump.id, row]));
    const counts = new Map<string, number>();
    const seen = new Set<string>();
    const fail = () =>
      new Error("Conflict error. Seed permission audience changed");
    for (const { dump, new: local } of entries("roles-to-permissions")) {
      const role = roles.get(dump.roleId);
      if (
        !local ||
        seen.has(local.id) ||
        assignments.get(dump.permissionId) !== local.permissionId ||
        Boolean(dump.deletedAt) !== Boolean(local.deletedAt) ||
        !role ||
        role.new.id !== local.roleId ||
        Boolean(role.new.deletedAt) !== Boolean(role.dump.deletedAt)
      )
        throw fail();
      seen.add(local.id);
      counts.set(dump.permissionId, (counts.get(dump.permissionId) ?? 0) + 1);
    }
    const managed = new Set(
      permissions
        .filter(({ dump }) => dump.__audience)
        .map(({ new: local }) => local.id),
    );
    await trackRepositoryRead(RoleGrant, db, undefined, { endpoints: false });
    const current = await db
      .select({ id: RoleGrant.id, permissionId: RoleGrant.permissionId })
      .from(RoleGrant)
      .where(isNull(RoleGrant.deletedAt));
    if (
      current.some((row) => managed.has(row.permissionId) && !seen.has(row.id))
    )
      throw fail();
    for (const { dump } of permissions) {
      if (
        dump.__audience &&
        dump.__audience.roles !== (counts.get(dump.id) ?? 0)
      )
        throw fail();
    }
  }
}
