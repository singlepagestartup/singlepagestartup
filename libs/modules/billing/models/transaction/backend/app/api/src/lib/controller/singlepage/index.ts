import { inject, injectable } from "inversify";
import { DI, RESTController } from "@sps/shared-backend-api";
import type { IModel } from "@sps/billing/models/transaction/sdk/model";
import { Service } from "../../service";

// Posting and settlement run through the authorized business operation.
@injectable()
export class Controller extends RESTController<IModel> {
  constructor(@inject(DI.IService) service: Service) {
    super(service);
    this.bindHttpRoutes([
      { method: "GET", path: "/admin-records", handler: this.find },
    ]);
  }
}
