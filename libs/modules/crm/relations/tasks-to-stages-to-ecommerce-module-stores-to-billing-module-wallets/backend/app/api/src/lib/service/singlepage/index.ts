import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/tasks-to-stages-to-ecommerce-module-stores-to-billing-module-wallets/backend/repository/database";

import type { Repository } from "../../repository";
@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  declare repository: Repository;
  attachBudget(...args: Parameters<Repository["attachBudget"]>) {
    return this.repository.attachBudget(...args);
  }
}
