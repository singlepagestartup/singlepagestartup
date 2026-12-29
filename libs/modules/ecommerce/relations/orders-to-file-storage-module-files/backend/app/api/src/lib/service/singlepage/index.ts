import { createModules } from "@sps/ecommerce/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/orders-to-file-storage-module-files/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  // Completed task events retain the original result file after archival.
  eventHistoryProjection(alias: string) {
    return this.selectProjection(alias, undefined, true);
  }
  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }
}
