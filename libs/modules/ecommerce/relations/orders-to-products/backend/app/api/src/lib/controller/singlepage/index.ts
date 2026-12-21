import "reflect-metadata";
import { inject, injectable } from "inversify";
import { DI, RESTController } from "@sps/shared-backend-api";
import type { IModel } from "@sps/ecommerce/relations/orders-to-products/sdk/model";
import { Service } from "../../service";
import { Context } from "hono";
import { Handler as Total } from "../startup/total";

@injectable()
export class Controller extends RESTController<IModel> {
  service: Service;

  constructor(@inject(DI.IService) service: Service) {
    super(service);

    this.service = service;

    this.bindHttpRoutes([
      {
        method: "GET",
        path: "/:id/total",
        handler: this.total,
      },
      ...this.httpRoutes,
    ]);
  }

  async total(c: Context, next: any): Promise<Response> {
    return new Total(this.service).execute(c, next);
  }
}
