import { UUID_VALUE_REGEX } from "@sps/shared-utils";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { Table as Permission } from "@sps/rbac/models/permission/backend/repository/database";
import { Table as RoleGrant } from "@sps/rbac/relations/roles-to-permissions/backend/repository/database";
import { and, eq, inArray, isNull, ne } from "drizzle-orm";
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
  /** Serialize purges sharing a permission. Even a hidden permission may later be restored. */
  static async assertRestrictedAfterRemoval(
    db: Repository["db"],
    permissionId: string,
    removed: { roleId: string } | { grantId: string },
  ) {
    await trackRepositoryRead(Permission, db, {
      and: [{ column: "id", method: "eq", value: permissionId }],
    });
    await db
      .select({ id: Permission.id })
      .from(Permission)
      .where(eq(Permission.id, permissionId))
      .for("update");
    await trackRepositoryRead(
      RoleGrant,
      db,
      { and: [{ column: "permissionId", method: "eq", value: permissionId }] },
      { endpoints: false },
    );
    const [remaining] = await db
      .select({ id: RoleGrant.id })
      .from(RoleGrant)
      .where(
        and(
          eq(RoleGrant.permissionId, permissionId),
          "roleId" in removed
            ? ne(RoleGrant.roleId, removed.roleId)
            : ne(RoleGrant.id, removed.grantId),
        ),
      )
      .limit(1);
    if (!remaining) {
      throw new Error(
        "Conflict error. Destroy the restricted permission or assign a replacement role first",
      );
    }
  }

  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (action !== "destroy") {
      return;
    }
    await trackRepositoryRead(
      RoleGrant,
      this.db,
      { and: [{ column: "roleId", method: "eq", value: record.id }] },
      { endpoints: false },
    );
    const grants = await this.db
      .selectDistinct({ id: RoleGrant.permissionId })
      .from(RoleGrant)
      .where(eq(RoleGrant.roleId, record.id))
      .orderBy(RoleGrant.permissionId);
    for (const grant of grants) {
      await Repository.assertRestrictedAfterRemoval(this.db, grant.id, {
        roleId: record.id,
      });
    }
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

  static generatedOwner(slug: string) {
    for (const [pattern, route] of [
      [/^subject-(.+)-profiles-owner$/, "/api/rbac/subjects"],
      [/^subject-(.+)$/, "/api/rbac/subjects"],
      [/^social-profile-(.+)-knowledge-owner$/, "/api/social/profiles"],
      [/^order-work-artifact-(.+)$/, "/api/ecommerce/orders"],
      [/^store-employee-chat-(.+)-profile-manager$/, "/api/social/chats"],
    ] as const) {
      const id = pattern.exec(slug)?.[1];
      if (id && UUID_VALUE_REGEX.test(id)) return { id, route };
    }
    return undefined;
  }

  protected override async prepareSnapshotRecord(data: Record<string, any>) {
    const target = Repository.generatedOwner(data.slug);
    if (!target) {
      if (data.variant === "personal")
        throw new Error("Conflict error. Unknown personal role owner");
      return data;
    }
    const table = recordTableForRoute(target.route);
    const local = table && (await this.snapshotLocalId(table, target.id));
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

  /** Include revoked grants so a starter dump cannot silently make their targets public. */
  static async permissionAudience(db: Repository["db"]) {
    const audience = new Map<string, { count: number; portable: boolean }>();
    await trackRepositoryRead(RoleGrant, db, undefined, { endpoints: false });
    await trackRepositoryRead(Table, db);
    const bindings = await db
      .select({
        permissionId: RoleGrant.permissionId,
        deletedAt: RoleGrant.deletedAt,
        roleDeletedAt: Table.deletedAt,
        slug: Table.slug,
        variant: Table.variant,
      })
      .from(RoleGrant)
      .innerJoin(Table, eq(Table.id, RoleGrant.roleId));
    for (const binding of bindings) {
      const value = audience.get(binding.permissionId) ?? {
        count: 0,
        portable: true,
      };
      value.count++;
      if (
        binding.deletedAt ||
        binding.roleDeletedAt ||
        Repository.installationRole(binding)
      )
        value.portable = false;
      audience.set(binding.permissionId, value);
    }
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
      new Error("Conflict error. Snapshot permission audience changed");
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
    const managed = new Set(assignments.values());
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
      if (dump.__audience.roles !== (counts.get(dump.id) ?? 0)) throw fail();
    }
  }

  // Installation-specific roles have no place in the public starter snapshot.
  static installationRole({
    slug,
    variant,
  }: Pick<typeof Table.$inferSelect, "slug" | "variant">) {
    return variant === "personal" || Boolean(Repository.generatedOwner(slug));
  }

  static async installationRoleIds(db: Repository["db"]) {
    await trackRepositoryRead(Table, db);
    const roles = await db
      .select({ id: Table.id, slug: Table.slug, variant: Table.variant })
      .from(Table);
    return new Set(
      roles.filter(Repository.installationRole).map((row) => row.id),
    );
  }

  protected override async selectDumpRecords(
    rows: (typeof Table.$inferSelect)[],
  ) {
    return rows.filter((row) => !Repository.installationRole(row));
  }
}
