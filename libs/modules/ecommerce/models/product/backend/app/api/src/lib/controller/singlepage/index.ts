import "reflect-metadata";
import { inject, injectable } from "inversify";
import { DI, RESTController } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/models/product/backend/repository/database";
import { Service } from "../../service";
import { Context } from "hono";
import { Handler as Extended } from "../startup/extended";

@injectable()
export class Controller extends RESTController<(typeof Table)["$inferSelect"]> {
  service: Service;

  constructor(@inject(DI.IService) service: Service) {
    super(service);

    this.service = service;

    this.bindHttpRoutes([
      {
        method: "GET",
        path: "/:id/extended",
        handler: this.extended,
      },
      ...this.httpRoutes,
    ]);
  }

  async extended(c: Context): Promise<Response> {
    return new Extended(this.service).execute(c);
  }
}
