import "reflect-metadata";
import { inject, injectable } from "inversify";
import { DI, RESTController } from "@sps/shared-backend-api";
import type { IAdminRecord } from "@sps/crm/models/task/sdk/model";
import { Service } from "../../service";

@injectable()
export class Controller extends RESTController<{
  [K in keyof IAdminRecord]: IAdminRecord[K];
}> {
  constructor(@inject(DI.IService) task: Service) {
    super(task);
    this.bindHttpRoutes(
      this.administrativeHttpRoutes([], task.administrativeTaskRecords(), true),
    );
  }
}
