import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/stores-to-billing-module-wallets-to-billing-module-currencies/backend/repository/database";

import type { Repository } from "../../repository";
@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  declare repository: Repository;
  async lockCurrencies(ids: string[]) {
    await this.repository.lockCurrencies(ids);
  }
}
