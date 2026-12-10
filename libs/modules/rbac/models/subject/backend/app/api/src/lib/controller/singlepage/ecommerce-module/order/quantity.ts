import { STORE_TEST_ORDER_VARIANT } from "@sps/ecommerce/models/order/sdk/model";
import { RBAC_JWT_SECRET, RBAC_SECRET_KEY, UUID_VALUE_REGEX } from "@sps/shared-utils";
import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { authorization, getHttpErrorType, verifyJwt } from "@sps/backend-utils";
import { Service } from "../../../../service";

export class Handler {
  service: Service;

  constructor(service: Service) {
    this.service = service;
  }

  async execute(c: Context, next: any): Promise<Response> {
    try {
      if (!RBAC_JWT_SECRET) {
        throw new Error("Configuration error. RBAC_JWT_SECRET not set");
      }

      if (!RBAC_SECRET_KEY) {
        throw new Error("Configuration error. RBAC_SECRET_KEY not set");
      }

      const id = c.req.param("id");

      if (!id || !UUID_VALUE_REGEX.test(id)) {
        throw new Error("Validation error. Expected a subject UUID");
      }

      const token = authorization(c);

      if (!token) {
        throw new Error("Validation error. No token");
      }

      const decoded = await verifyJwt(token, RBAC_JWT_SECRET, {
        type: "access",
      });

      if (decoded?.["subject"]?.["id"] !== id) {
        throw new Error("Validation error. Only order owner can update order");
      }

      const subjectsToEcommerceModuleOrders =
        await this.service.module.subjectsToEcommerceModuleOrders.find({
          params: {
            filters: {
              and: [
                {
                  column: "subjectId",
                  method: "eq",
                  value: id,
                },
              ],
            },
          },
        });

      if (!subjectsToEcommerceModuleOrders?.length) {
        return c.json({
          data: 0,
        });
      }

      const ecommerceModuleOrdersWithCartType =
        await this.service.modules.ecommerce.order.find({
          params: {
            filters: {
              and: [
                {
                  column: "id",
                  method: "inArray",
                  value: subjectsToEcommerceModuleOrders.map(
                    (subjectToEcommerceModuleOrder) =>
                      subjectToEcommerceModuleOrder.ecommerceModuleOrderId,
                  ),
                },
                {
                  column: "type",
                  method: "eq",
                  value: "cart",
                },
                {
                  column: "status",
                  method: "eq",
                  value: "new",
                },
                {
                  column: "variant",
                  method: "ne",
                  value: STORE_TEST_ORDER_VARIANT,
                },
              ],
            },
          },
        });

      if (!ecommerceModuleOrdersWithCartType?.length) {
        return c.json({
          data: 0,
        });
      }

      let quantity = 0;

      for (const ecommerceModuleOrderWithCartType of ecommerceModuleOrdersWithCartType) {
        const ecommerceModuleOrderQuantity =
          await this.service.modules.ecommerce.order.findByIdQuantity({
            id: ecommerceModuleOrderWithCartType.id,
          });

        quantity += ecommerceModuleOrderQuantity;
      }

      return c.json({
        data: quantity,
      });
    } catch (error: any) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
