import type { Repository } from "../../repository";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/crm/models/task/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  reconciliationProjection(alias: string) {
    return this.selectProjection(alias, undefined, true);
  }

  reviseTask(id: string, data: Partial<typeof Table.$inferInsert>) {
    return (this.repository as Repository).revise(id, data);
  }

  taskHistoryProjection(alias: string) {
    return (this.repository as Repository).openingHistory(alias);
  }
}
