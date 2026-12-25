import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { UUID_PATH_SEGMENT_REGEX, UUID_VALUE_REGEX } from "@sps/shared-utils";
import {
  DatabaseRepository,
  defaultAppAssembly,
  type IAppAssembly,
  recordTableForRoute,
  trackRepositoryRead,
  type ISeedResult,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/permission/backend/repository/database";

import { Table as BillingGrant } from "@sps/rbac/relations/permissions-to-billing-module-currencies/backend/repository/database";
import { Table as Currency } from "@sps/billing/models/currency/backend/repository/database";
import { eq, isNull } from "drizzle-orm";

interface IRoleAudience {
  inspect(
    db: Repository["db"],
  ): Promise<Map<string, { count: number; portable: boolean }>>;
  validate(db: Repository["db"], seeds: ISeedResult[]): Promise<void>;
}

function roleAudienceBinding(): { owner?: IRoleAudience } {
  return {};
}

function roleAudience(assembly: IAppAssembly = defaultAppAssembly) {
  const { owner } = assembly.getOrCreate(roleAudienceBinding);
  if (!owner)
    throw new Error(
      "Configuration error. Permission audience is not configured",
    );
  return owner;
}

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  static configureRoleAudience(assembly: IAppAssembly, owner: IRoleAudience) {
    assembly.getOrCreate(roleAudienceBinding).owner = owner;
  }

  /** Count restrictions before applying the public projection or any relation filters. */
  protected override async snapshotRows(rows: Record<string, any>[]) {
    const roles = await roleAudience(this.appAssembly).inspect(this.db);
    const currencies = new Map<string, number>();
    await trackRepositoryRead(BillingGrant, this.db, undefined, {
      endpoints: false,
    });
    const links = await this.db
      .select({ id: BillingGrant.permissionId })
      .from(BillingGrant);
    for (const { id } of links) {
      currencies.set(id, (currencies.get(id) ?? 0) + 1);
    }
    return rows.map((row) => ({
      ...row,
      __audience: {
        roles: roles.get(row.id)?.count ?? 0,
        currencies: currencies.get(row.id) ?? 0,
      },
    }));
  }

  private async localPath(path: string) {
    const parts = path.split("/");
    let module = parts[2];
    for (let i = 3; i < parts.length; i++) {
      const part = parts[i];
      if (part.endsWith("-module")) {
        module = part.slice(0, -7);
      }
      if (!UUID_VALUE_REGEX.test(part)) continue;
      const collection = parts[i - 1];
      const route = parts.slice(0, i).join("/");
      // The order-work API addresses a file under its order's artifacts.
      const nested =
        collection === "artifacts" && parts[i - 2] === "work"
          ? "/api/file-storage/files"
          : "/api/" + module + "/" + collection;
      const target = recordTableForRoute(route) ?? recordTableForRoute(nested);
      const local = target && (await this.snapshotLocalId(target, part));
      if (!local)
        throw new Error(
          "Conflict error. Missing permission path target for " + nested,
        );
      parts[i] = local;
    }
    return parts.join("/");
  }

  protected override async prepareSnapshotRecord(data: Record<string, any>) {
    const { __audience, ...row } = data;
    if (
      !Number.isSafeInteger(__audience?.roles) ||
      !Number.isSafeInteger(__audience?.currencies)
    ) {
      throw new Error("Conflict error. Missing permission audience");
    }
    if (
      row.type === "HTTP" &&
      Repository.installationGrant({ type: row.type, path: row.path })
    ) {
      row.path = await this.localPath(row.path);
    }
    return row;
  }

  /** A missing binding must never turn a restricted grant into a public one. */
  protected override async validateSnapshot(seeds: ISeedResult[]) {
    const entries = (name: string) =>
      seeds.find((item) => item.module === "rbac" && item.name === name)
        ?.seeds ?? [];
    const permissions = entries("permission");
    await roleAudience(this.appAssembly).validate(this.db, seeds);
    const counts = new Map<string, number>();
    const fail = () =>
      new Error("Conflict error. Snapshot permission audience changed");
    const seen = new Set<string>();
    const assignments = new Map(
      permissions.map((row) => [row.dump.id, row.new.id]),
    );
    for (const { dump, new: local } of entries(
      "permissions-to-billing-module-currencies",
    )) {
      const permissionId = dump.permissionId;
      if (
        !local ||
        seen.has(local.id) ||
        assignments.get(permissionId) !== local.permissionId ||
        Boolean(dump.deletedAt) !== Boolean(local.deletedAt) ||
        dump.amount !== local.amount ||
        local.billingModuleCurrencyId !==
          (await this.snapshotLocalId(Currency, dump.billingModuleCurrencyId))
      )
        throw fail();
      seen.add(local.id);
      counts.set(permissionId, (counts.get(permissionId) ?? 0) + 1);
    }
    const managed = new Set(assignments.values());
    await trackRepositoryRead(BillingGrant, this.db, undefined, {
      endpoints: false,
    });
    const current = await this.db
      .select({ id: BillingGrant.id, permissionId: BillingGrant.permissionId })
      .from(BillingGrant)
      .where(isNull(BillingGrant.deletedAt));
    if (
      current.some((row) => managed.has(row.permissionId) && !seen.has(row.id))
    )
      throw fail();
    for (const { dump } of permissions) {
      if (dump.__audience.currencies !== (counts.get(dump.id) ?? 0))
        throw fail();
    }
  }

  // A public starter snapshot cannot represent an installation-specific target.
  static installationGrant({
    type,
    path,
  }: Pick<typeof Table.$inferSelect, "type" | "path">) {
    return (
      type === "HTTP" &&
      (path.search(UUID_PATH_SEGMENT_REGEX) !== -1 ||
        /\/(?:deleted|:uuid\/(?:restore|destroy))\/?$/.test(path))
    );
  }

  static async installationGrantIds(
    db: Repository["db"],
    assembly?: IAppAssembly,
  ) {
    await trackRepositoryRead(Table, db);
    const permissions = await db
      .select({ id: Table.id, type: Table.type, path: Table.path })
      .from(Table);
    const local = new Set(
      permissions.filter(Repository.installationGrant).map((row) => row.id),
    );
    const audience = await roleAudience(assembly).inspect(db);
    for (const [id, restriction] of audience) {
      if (!restriction.portable) local.add(id);
    }
    await trackRepositoryRead(BillingGrant, db, undefined, {
      endpoints: false,
    });
    await trackRepositoryRead(Currency, db);
    const billing = await db
      .select({
        permissionId: BillingGrant.permissionId,
        deletedAt: BillingGrant.deletedAt,
        currencyDeletedAt: Currency.deletedAt,
      })
      .from(BillingGrant)
      .innerJoin(
        Currency,
        eq(Currency.id, BillingGrant.billingModuleCurrencyId),
      );
    for (const binding of billing) {
      if (binding.deletedAt || binding.currencyDeletedAt)
        local.add(binding.permissionId);
    }
    return local;
  }

  protected override async selectDumpRecords(
    rows: (typeof Table.$inferSelect)[],
  ) {
    const local = await Repository.installationGrantIds(
      this.db,
      this.appAssembly,
    );
    return rows.filter((row) => !local.has(row.id));
  }
}
