import { RBAC_JWT_SECRET, RBAC_SECRET_KEY, UUID_VALUE_REGEX } from "@sps/shared-utils";
import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { authorization, getHttpErrorType, verifyJwt } from "@sps/backend-utils";
import { Service } from "../../../../service";
import { type IResult } from "@sps/ecommerce/models/order/sdk/server";
import { IModel as IEcommerceModuleOrder } from "@sps/ecommerce/models/order/sdk/model";
import { IModel as IBillingModuleCurrency } from "@sps/billing/models/currency/sdk/model";

import { withConsistencySnapshot } from "@sps/shared-backend-api";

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

      return await withConsistencySnapshot(async () => {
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
            data: [],
            unpriced: [],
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
                ],
              },
            },
          });

        if (!ecommerceModuleOrdersWithCartType?.length) {
          return c.json({
            data: [],
            unpriced: [],
          });
        }

        const totalsMap = new Map<
          string,
          {
            billingModuleCurrency: IBillingModuleCurrency;
            total: number;
            orders: (IEcommerceModuleOrder & {
              total: IResult["ITotalResult"];
            })[];
          }
        >();

        const unpriced: import("@sps/ecommerce/relations/orders-to-products/sdk/model").IUnpricedOrderToProduct[] =
          [];
        for (const ecommerceModuleOrder of ecommerceModuleOrdersWithCartType) {
          const ecommerceModuleOrderTotals =
            await this.service.modules.ecommerce.order.findByIdTotal({
              id: ecommerceModuleOrder.id,
            });

          unpriced.push(...ecommerceModuleOrderTotals.unpriced);
          for (const ecommerceModuleOrderTotal of ecommerceModuleOrderTotals.totals) {
            const currencyId =
              ecommerceModuleOrderTotal.billingModuleCurrency.id;
            if (totalsMap.has(currencyId)) {
              const entry = totalsMap.get(currencyId)!;
              entry.total += ecommerceModuleOrderTotal.total;

              if (!entry.orders.some((o) => o.id === ecommerceModuleOrder.id)) {
                entry.orders.push({
                  ...ecommerceModuleOrder,
                  total: ecommerceModuleOrderTotals.totals,
                });
              }
            } else {
              totalsMap.set(currencyId, {
                billingModuleCurrency:
                  ecommerceModuleOrderTotal.billingModuleCurrency,
                total: ecommerceModuleOrderTotal.total,
                orders: [
                  {
                    ...ecommerceModuleOrder,
                    total: ecommerceModuleOrderTotals.totals,
                  },
                ],
              });
            }
          }
        }

        return c.json({
          data: Array.from(totalsMap.values()),
          unpriced,
        });
      });
    } catch (error: any) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
