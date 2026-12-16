import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { UUID_PATH_SEGMENT_REGEX } from "@sps/shared-utils";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/permission/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  // Seed remaps foreign keys, but a UUID inside an HTTP path remains literal.
  static installationGrant({
    type,
    path,
  }: Pick<typeof Table.$inferSelect, "type" | "path">) {
    return type === "HTTP" && path.search(UUID_PATH_SEGMENT_REGEX) !== -1;
  }

  static async installationGrantIds(db: Repository["db"]) {
    const permissions = await db
      .select({ id: Table.id, type: Table.type, path: Table.path })
      .from(Table);
    return new Set(
      permissions.filter(Repository.installationGrant).map((row) => row.id),
    );
  }

  protected override async selectDumpRecords(
    rows: (typeof Table.$inferSelect)[],
  ) {
    return rows.filter((row) => !Repository.installationGrant(row));
  }
}
