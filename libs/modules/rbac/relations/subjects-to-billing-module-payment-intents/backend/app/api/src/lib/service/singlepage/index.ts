import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-billing-module-payment-intents/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  override populateLinks() {
    return [
      ...super.populateLinks(),
      this.populateTarget(
        "billingModulePaymentIntentId",
        this.modules.billing.paymentIntent,
      ),
    ];
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }
}
