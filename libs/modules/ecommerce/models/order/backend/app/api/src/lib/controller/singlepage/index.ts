import "reflect-metadata";
import { inject, injectable } from "inversify";
import { DI, RESTController } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/models/order/backend/repository/database";
import { Service } from "../../service";
import { Context } from "hono";
import { Handler as Update } from "../startup/update";
import { Handler as Check } from "../startup/find-by-id/check";
import { Handler as CheckoutAttributes } from "../startup/find-by-id/checkout-attributes";
import { Handler as ClearOldOrders } from "../startup/clear-old-orders";
import { Handler as Total } from "../startup/find-by-id/total";
import { Handler as Quantity } from "../startup/find-by-id/quantity";
import { Handler as OrdersToProductsUpdate } from "../startup/find-by-id/orders-to-products/update";
import { Handler as FindByIdExtended } from "../startup/find-by-id/extended";

@injectable()
export class Controller extends RESTController<(typeof Table)["$inferSelect"]> {
  service: Service;

  constructor(@inject(DI.IService) service: Service) {
    super(service);

    this.service = service;

    this.bindHttpRoutes([
      {
        method: "GET",
        path: "/:uuid/checkout-attributes",
        handler: this.checkoutAttributes,
      },
      {
        method: "GET",
        path: "/:uuid/checkout-attributes/:billingModuleCurrencyId",
        handler: this.checkoutAttributesByCurrency,
      },
      {
        method: "POST",
        path: "/:uuid/check",
        handler: this.check,
      },
      {
        method: "POST",
        path: "/clear-old-orders",
        handler: this.clearOldOrders,
      },
      {
        method: "GET",
        path: "/:id/total",
        handler: this.total,
      },
      {
        method: "GET",
        path: "/:id/quantity",
        handler: this.quantity,
      },
      {
        method: "GET",
        path: "/:id/extended",
        handler: this.findByIdExtended,
      },
      {
        method: "PATCH",
        path: "/:id/orders-to-products/:orderToProductId",
        handler: this.ordersToProductsUpdate,
      },
      ...this.httpRoutes,
    ]);
  }

  async update(c: Context, next: any): Promise<Response> {
    return new Update(this.service).execute(c, next);
  }

  async check(c: Context, next: any): Promise<Response> {
    return new Check(this.service).execute(c, next);
  }

  async checkoutAttributes(c: Context, next: any): Promise<Response> {
    return new CheckoutAttributes(this.service).execute(c, next);
  }

  async checkoutAttributesByCurrency(c: Context, next: any): Promise<Response> {
    return new CheckoutAttributes(this.service).execute(c, next);
  }

  async clearOldOrders(c: Context, next: any): Promise<Response> {
    return new ClearOldOrders(this.service).execute(c, next);
  }

  async total(c: Context, next: any): Promise<Response> {
    return new Total(this.service).execute(c, next);
  }

  async quantity(c: Context, next: any): Promise<Response> {
    return new Quantity(this.service).execute(c, next);
  }

  async findByIdExtended(c: Context): Promise<Response> {
    return new FindByIdExtended(this.service).execute(c);
  }

  async ordersToProductsUpdate(c: Context, next: any): Promise<Response> {
    return new OrdersToProductsUpdate(this.service).execute(c, next);
  }
}
