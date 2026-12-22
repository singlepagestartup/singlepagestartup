import { RBAC_SECRET_KEY } from "@sps/shared-utils";
import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { Service } from "../../../service";
import { api } from "@sps/ecommerce/models/order/sdk/server";
import { getHttpErrorType } from "@sps/backend-utils";

export class Handler {
  service: Service;

  constructor(service: Service) {
    this.service = service;
  }

  async execute(c: Context, next: any): Promise<Response> {
    try {
      if (!RBAC_SECRET_KEY) {
        throw new Error("Configuration error. RBAC secret key not found");
      }

      const uuid = c.req.param("uuid");
      const body = await c.req.parseBody();

      if (!uuid) {
        throw new Error("Validation error. Invalid id. Got: " + uuid);
      }

      if (typeof body["data"] !== "string") {
        throw new Error(
          "Invalid body['data']: " +
            body["data"] +
            ". Expected string, got: " +
            typeof body["data"],
        );
      }

      const previousEntity = await this.service.findById({ id: uuid });

      const data = JSON.parse(body["data"]);

      const entity = await this.service.update({ id: uuid, data });

      if (data.ordersToProducts) {
        const ordersToProducts =
          await this.service.module.ordersToProducts.findSelection({
            params: {
              filters: {
                and: [
                  {
                    column: "orderId",
                    method: "eq",
                    value: uuid,
                  },
                ],
              },
            },
          });

        if (!ordersToProducts?.length) {
          throw new Error("Not Found error. No orders to products found");
        }

        for (const orderToProduct of data.ordersToProducts) {
          const existingOrderToProduct = ordersToProducts.find(
            (item) => item.id === orderToProduct.id,
          );

          if (existingOrderToProduct) {
            await api.ordersToProductsUpdate({
              id: uuid,
              orderToProductId: orderToProduct.id,
              data: {
                ...existingOrderToProduct,
                quantity: orderToProduct.quantity,
              },
              options: {
                headers: {
                  "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
                },
              },
            });
          }
        }

        return c.json({
          data: entity,
        });
      }

      await this.onPaymentStatusUpdated({ previousEntity, entity });

      return c.json({
        data: entity,
      });
    } catch (error: any) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }

  async onPaymentStatusUpdated({
    previousEntity,
    entity,
  }: {
    previousEntity: Awaited<ReturnType<Service["findById"]>>;
    entity: Awaited<ReturnType<Service["findById"]>>;
  }) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC secret key not found");
    }
    const uuid = entity?.id;
    if (!uuid) {
      return;
    }
    if (
      entity?.status === "paid" &&
      previousEntity &&
      ["paying", "canceling", "canceled"].includes(previousEntity.status)
    ) {
      await this.service.paymentEffects.recoverReceipt(uuid);
    }
  }
}
