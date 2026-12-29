import {
  activeRecord,
  trackRepositoryRead,
  DatabaseRepository,
  recordTableForRoute,
} from "@sps/shared-backend-api";
import { and, eq, inArray, isNull } from "drizzle-orm";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { UUID_PATH_SEGMENT_REGEX, UUID_VALUE_REGEX } from "@sps/shared-utils";

import { Table } from "@sps/rbac/models/permission/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async lockForGrantRemoval(permissionId: string) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "eq", value: permissionId }],
    });
    await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(eq(Table.id, permissionId))
      .for("update");
  }

  async storedReads(paths: string[]) {
    if (!paths.length) return [];
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "path", method: "inArray", value: paths }],
    });
    return this.db
      .select({ id: Table.id, path: Table.path })
      .from(Table)
      .where(
        and(
          eq(Table.type, "HTTP"),
          eq(Table.method, "GET"),
          inArray(Table.path, paths),
        ),
      );
  }

  async insertMissing(rows: (typeof Table.$inferInsert)[]) {
    await this.db
      .insert(Table)
      .values(rows)
      .onConflictDoNothing({
        target: [Table.type, Table.method, Table.path],
        where: isNull(Table.deletedAt),
      });
  }
  async lockReads(distinct: string[]) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "path", method: "inArray", value: distinct }],
    });
    const rows = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          eq(Table.type, "HTTP"),
          eq(Table.method, "GET"),
          inArray(Table.path, distinct),
        ),
      )
      .orderBy(Table.path)
      .for("share");
    return rows;
  }
  async deleteReads(paths: readonly string[]) {
    if (!paths.length) return;
    await this.db
      .delete(Table)
      .where(
        and(
          eq(Table.type, "HTTP"),
          inArray(Table.method, ["GET", "HEAD"]),
          inArray(Table.path, [...paths]),
        ),
      );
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

  protected override async prepareSeedRecord(row: Record<string, any>) {
    if (
      row.type === "HTTP" &&
      row.path.search(UUID_PATH_SEGMENT_REGEX) !== -1
    ) {
      row.path = await this.localPath(row.path);
    }
    return row;
  }
}
