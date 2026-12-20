import "reflect-metadata";
import { inject, injectable } from "inversify";
import { DI, RESTController } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/backend/repository/database";

@injectable()
export class Controller extends RESTController<(typeof Table)["$inferSelect"]> {
  constructor(@inject(DI.IService) service: import("../../service").Service) {
    super(service);
    this.bindHttpRoutes(
      this.administrativeHttpRoutes([
        { method: "GET", path: "/admin-records", handler: this.find },
      ]),
    );
  }
}
