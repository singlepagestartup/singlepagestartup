import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/roles-to-ecommerce-module-products/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  override populateLinks() {
    return [
      ...super.populateLinks(),
      this.populateTarget(
        "ecommerceModuleProductId",
        this.modules.ecommerce.product,
      ),
    ];
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }
}
