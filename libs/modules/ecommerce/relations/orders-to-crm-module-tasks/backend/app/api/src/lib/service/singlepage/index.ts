import { createService as createOffers } from "@sps/ecommerce/relations/stores-to-products/backend/app/api/src/lib/bootstrap";
import { createService as createTaskOffers } from "@sps/ecommerce/relations/stores-to-products-to-crm-module-tasks/backend/app/api/src/lib/bootstrap";
import { createModules } from "@sps/ecommerce/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/orders-to-crm-module-tasks/backend/repository/database";

import type { Repository } from "../../repository";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  private get offers() {
    return createOffers(this.appAssembly);
  }
  private get taskOffers() {
    return createTaskOffers(this.appAssembly);
  }
  private get crm() {
    return this.appAssembly.getOrCreate(createModules).crm;
  }

  lockOrder(storeId: string, orderId: string) {
    return this.repository.lockOrder(storeId, orderId);
  }
  async commerce(taskIds: string[]) {
    const taskFilter = {
      column: "taskId",
      method: "inArray" as const,
      value: taskIds,
    };
    const params = {
      filters: { and: [taskFilter] },
      orderBy: {
        and: [
          { column: "createdAt", method: "asc" as const },
          { column: "id", method: "asc" as const },
        ],
      },
    };
    const [orders, links, selectionHistory] = await Promise.all([
      this.find({ params }),
      this.taskOffers.find({ params }),
      this.crm.tasksToStages.find({
        params: {
          filters: {
            and: [
              taskFilter,
              {
                column: "kind",
                method: "inArray",
                value: ["opened", "offer-attached", "order-attached"],
              },
            ],
          },
          orderBy: { and: [{ column: "revision", method: "asc" }] },
        },
      }),
    ]);
    const products = links.length
      ? await this.offers.find({
          params: {
            filters: {
              and: [
                {
                  column: "id",
                  method: "inArray",
                  value: links.map((link) => link.offerId),
                },
              ],
            },
          },
        })
      : [];
    const byId = new Map(products.map((offer) => [offer.id, offer.productId]));
    const offers = links.flatMap(({ taskId, offerId }) => {
      const productId = byId.get(offerId);
      return productId ? [{ taskId, offerId, productId }] : [];
    });
    return { orders, offers, selectionHistory };
  }

  async byCommerce(
    column: "offerId" | "productId" | "orderId",
    values: string[],
  ) {
    if (!values.length) return [];
    if (column === "orderId") {
      return this.find({
        params: {
          filters: { and: [{ column, method: "inArray", value: values }] },
        },
      });
    }
    const offers = await this.offers.find({
      params: {
        filters: {
          and: [
            {
              column: column === "productId" ? column : "id",
              method: "inArray",
              value: values,
            },
          ],
        },
      },
    });
    if (!offers.length) return [];
    return this.taskOffers.find({
      params: {
        filters: {
          and: [
            {
              column: "offerId",
              method: "inArray",
              value: offers.map((offer) => offer.id),
            },
          ],
        },
      },
    });
  }

  async consultationForOrderTask(
    orderTaskId: string,
    consultationTaskId: string,
    orderId: string,
  ) {
    const task = {
      column: "taskId",
      method: "eq" as const,
      value: orderTaskId,
    };
    const [order] = await this.find({
      params: {
        filters: {
          and: [
            task,
            { column: "orderId", method: "eq", value: orderId },
            { column: "variant", method: "eq", value: "opening" },
          ],
        },
        limit: 1,
      },
    });
    if (!order) return;
    const [link] = await this.crm.tasksToTasks.find({
      params: {
        filters: {
          and: [
            task,
            {
              column: "relatedTaskId",
              method: "eq",
              value: consultationTaskId,
            },
            { column: "variant", method: "eq", value: "consultation" },
          ],
        },
        limit: 1,
      },
    });
    return link;
  }

  async attachOffer(taskId: string, offerId: string) {
    await this.taskOffers.findOrCreate({ data: { taskId, offerId } });
  }
  async attachOrder(taskId: string, orderId: string) {
    await this.findOrCreate({ data: { taskId, orderId } });
  }

  declare repository: Repository;
}
