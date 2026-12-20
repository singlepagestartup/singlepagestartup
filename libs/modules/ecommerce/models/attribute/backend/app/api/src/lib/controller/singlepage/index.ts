import "reflect-metadata";
import { inject, injectable } from "inversify";
import { DI, RESTController, UpdateHandler } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/models/attribute/backend/repository/database";
import { Service } from "../../service";
import type { Context, Next } from "hono";
import { Handler as BillingModuleCurrencyFind } from "../startup/billing-module-currency/find";

@injectable()
export class Controller extends RESTController<(typeof Table)["$inferSelect"]> {
  service: Service;

  constructor(@inject(DI.IService) service: Service) {
    super(service);
    this.service = service;
    this.bindHttpRoutes(
      this.administrativeHttpRoutes([
        {
          method: "GET",
          path: "/",
          handler: this.find,
        },
        {
          method: "GET",
          path: "/count",
          handler: this.count,
        },
        {
          method: "GET",
          path: "/:uuid",
          handler: this.findById,
        },
        {
          method: "GET",
          path: "/:id/billing-module-currencies",
          handler: this.billingModuleCurrencyFind,
        },
        {
          method: "POST",
          path: "/",
          handler: this.create,
        },
        {
          method: "PATCH",
          path: "/:uuid",
          handler: this.update,
        },
        {
          method: "DELETE",
          path: "/:uuid",
          handler: this.delete,
        },
      ]),
    );
  }

  override async update(c: Context, next: Next): Promise<Response> {
    const handler = new UpdateHandler<Context, typeof Table.$inferSelect>({
      repository: this.service.repository,
      update: (props) => this.service.updateFromHttp(props),
    });
    return handler.execute(c, next);
  }

  async billingModuleCurrencyFind(c: Context): Promise<Response> {
    return new BillingModuleCurrencyFind(this.service).execute(c);
  }
}
