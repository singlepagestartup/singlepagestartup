import "reflect-metadata";
import { inject, injectable } from "inversify";
import { DI, RESTController } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/orders-to-billing-module-transactions/backend/repository/database";

@injectable()
export class Controller extends RESTController<(typeof Table)["$inferSelect"]> {
  constructor(@inject(DI.IService) service: import("../../service").Service) {
    super(service);
    // Financial reads and writes go through the acting Subject's authorization.
    this.bindHttpRoutes([]);
  }
}
