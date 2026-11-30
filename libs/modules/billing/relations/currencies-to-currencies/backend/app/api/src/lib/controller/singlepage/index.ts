import { inject, injectable } from "inversify";
import { DI, RESTController } from "@sps/shared-backend-api";
import type { IModel } from "@sps/billing/relations/currencies-to-currencies/sdk/model";
import { Service } from "../../service";

// Observations are written only by the import service.
@injectable()
export class Controller extends RESTController<IModel> {
  constructor(@inject(DI.IService) service: Service) {
    super(service);
    this.bindHttpRoutes(
      this.httpRoutes.filter((route) => route.method === "GET"),
    );
  }
}
