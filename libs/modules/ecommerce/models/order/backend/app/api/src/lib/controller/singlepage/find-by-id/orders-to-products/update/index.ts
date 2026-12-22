import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { Service } from "../../../../../service";
import { getHttpErrorType } from "@sps/backend-utils";

export class Handler {
  service: Service;

  constructor(service: Service) {
    this.service = service;
  }

  async execute(c: Context, next: any): Promise<Response> {
    try {
      const id = c.req.param("id");

      if (!id) {
        throw new Error("Validation error. Invalid id. Got: " + id);
      }

      const orderToProductId = c.req.param("orderToProductId");

      if (!orderToProductId) {
        throw new Error(
          "Validation error. Invalid orderToProductId. Got: " +
            orderToProductId,
        );
      }

      const body = await c.req.parseBody();

      if (typeof body["data"] !== "string") {
        throw new Error("Validation error. Invalid body");
      }

      const data = JSON.parse(body["data"]);
      if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw new Error("Validation error. Invalid order line data");
      }

      const entity = await this.service.findById({ id });

      if (!entity) {
        throw new Error("Not Found error. Order not found");
      }

      const result = await this.service.module.ordersToProducts.updateSelection(
        {
          id: orderToProductId,
          expectedOrderId: entity.id,
          data,
        },
      );
      if (!result) {
        throw new Error("Not Found error. Order to product not found");
      }

      return c.json({
        data: result,
      });
    } catch (error: any) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
