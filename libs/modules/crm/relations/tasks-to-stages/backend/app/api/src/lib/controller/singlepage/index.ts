import "reflect-metadata";
import { inject, injectable } from "inversify";
import { DI, RESTController } from "@sps/shared-backend-api";
import type { IModel } from "@sps/crm/relations/tasks-to-stages/sdk/model";

import { Service } from "../../service";

@injectable()
export class Controller extends RESTController<
  IModel & Record<string, unknown>
> {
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
