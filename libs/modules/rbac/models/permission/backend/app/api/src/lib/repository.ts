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
import { isNull } from "drizzle-orm";

interface IRoleAudience {
  inspect(db: Repository["db"]): Promise<Map<string, number>>;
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

  /** Keep counts beside each permission so missing grant files fail closed. */
  protected override async prepareDumpRecords(rows: Record<string, any>[]) {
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
        roles: roles.get(row.id) ?? 0,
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
      // Lifecycle routes use the same record identity as the live collection.
      const end = ["trash", "cascade"].includes(parts[i - 1]) ? i - 1 : i;
      const collection = parts[end - 1];
      const route = parts.slice(0, end).join("/");
      // The order-work API addresses a file under its order's artifacts.
      const nested =
        collection === "artifacts" && parts[i - 2] === "work"
          ? "/api/file-storage/files"
          : "/api/" + module + "/" + collection;
      const target = recordTableForRoute(route) ?? recordTableForRoute(nested);
      const local = target && (await this.seedLocalId(target, part));
      if (!local)
        throw new Error(
          "Conflict error. Missing permission path target for " + nested,
        );
      parts[i] = local;
    }
    return parts.join("/");
  }

  protected override async prepareSeedRecord(data: Record<string, any>) {
    const { __audience, ...row } = data;
    if (
      (Object.hasOwn(row, "deletedAt") || __audience !== undefined) &&
      (!Number.isSafeInteger(__audience?.roles) ||
        !Number.isSafeInteger(__audience?.currencies))
    ) {
      throw new Error("Conflict error. Missing permission audience");
    }
    if (
      row.type === "HTTP" &&
      row.path.search(UUID_PATH_SEGMENT_REGEX) !== -1
    ) {
      row.path = await this.localPath(row.path);
    }
    return row;
  }

  /** A missing binding must never turn a restricted grant into a public one. */
  protected override async validateSeed(seeds: ISeedResult[]) {
    const entries = (name: string) =>
      seeds.find((item) => item.module === "rbac" && item.name === name)
        ?.seeds ?? [];
    const permissions = entries("permission");
    await roleAudience(this.appAssembly).validate(this.db, seeds);
    const counts = new Map<string, number>();
    const fail = () =>
      new Error("Conflict error. Seed permission audience changed");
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
          (await this.seedLocalId(Currency, dump.billingModuleCurrencyId))
      )
        throw fail();
      seen.add(local.id);
      counts.set(permissionId, (counts.get(permissionId) ?? 0) + 1);
    }
    const managed = new Set(
      permissions
        .filter(({ dump }) => dump.__audience)
        .map(({ new: local }) => local.id),
    );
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
      if (
        dump.__audience &&
        dump.__audience.currencies !== (counts.get(dump.id) ?? 0)
      )
        throw fail();
    }
  }
}
