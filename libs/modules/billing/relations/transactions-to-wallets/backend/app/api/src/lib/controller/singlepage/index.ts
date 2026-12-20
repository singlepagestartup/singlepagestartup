import { inject, injectable } from "inversify";
import { DI, RESTController } from "@sps/shared-backend-api";
import type { IModel } from "@sps/billing/relations/transactions-to-wallets/sdk/model";
import { Service } from "../../service";

// The posting service manages the wallets attached to a transaction.
@injectable()
export class Controller extends RESTController<IModel> {
  constructor(@inject(DI.IService) service: Service) {
    super(service);
    this.bindHttpRoutes(
      this.administrativeHttpRoutes([
        { method: "GET", path: "/admin-records", handler: this.find },
      ]),
    );
  }
}
