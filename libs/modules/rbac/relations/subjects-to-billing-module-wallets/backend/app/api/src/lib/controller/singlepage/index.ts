import { inject, injectable } from "inversify";
import { DI, RESTController } from "@sps/shared-backend-api";
import type { IModel } from "@sps/rbac/relations/subjects-to-billing-module-wallets/sdk/model";
import { Service } from "../../service";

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
