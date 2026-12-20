import { inject, injectable } from "inversify";
import { DI, RESTController } from "@sps/shared-backend-api";
import type { IModel } from "@sps/billing/relations/wallets-to-currencies/sdk/model";
import { Service } from "../../service";

// Subject operations own balance changes.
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
