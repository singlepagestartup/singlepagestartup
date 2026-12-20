import "reflect-metadata";
import { inject, injectable } from "inversify";
import { DI, RESTController } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/stores-to-products-to-crm-module-funnels/backend/repository/database";

import { Service } from "../../service";

@injectable()
export class Controller extends RESTController<typeof Table.$inferSelect> {
  constructor(@inject(DI.IService) service: Service) {
    super(service);
    this.bindHttpRoutes(
      this.administrativeHttpRoutes(
        [
          {
            method: "GET" as const,
            path: "/admin-records",
            handler: this.find.bind(this),
          },
        ],
        service.administrativeRecords(),
      ),
    );
  }
}
