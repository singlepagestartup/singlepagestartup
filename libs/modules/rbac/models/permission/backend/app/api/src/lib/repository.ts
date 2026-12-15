import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository, isRecordRoute } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/permission/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  // Seed allocates fresh IDs. A record grant only has meaning on its installation.
  static installationGrant({
    type,
    method,
    path,
  }: Pick<typeof Table.$inferSelect, "type" | "method" | "path">) {
    return (
      type === "HTTP" &&
      ["GET", "HEAD"].includes(method) &&
      (isRecordRoute(path) ||
        /^\/api\/(?:rbac\/subjects\/me\/file-storage-module\/files\/[0-9a-f-]{36}\/content|social\/profiles-to-chats\/[0-9a-f-]{36})$/i.test(
          path,
        ))
    );
  }
  protected override async selectDumpRecords(
    rows: (typeof Table.$inferSelect)[],
  ) {
    return rows.filter((row) => !Repository.installationGrant(row));
  }
}
