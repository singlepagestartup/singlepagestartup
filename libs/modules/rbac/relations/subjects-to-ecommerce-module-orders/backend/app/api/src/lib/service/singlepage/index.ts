import type { Repository } from "../../repository";
import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-ecommerce-module-orders/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  declare repository: Repository;
  async lockBuyer(actorId: string, orderId: string) {
    await this.repository.lockBuyer(actorId, orderId);
  }
  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }
}
