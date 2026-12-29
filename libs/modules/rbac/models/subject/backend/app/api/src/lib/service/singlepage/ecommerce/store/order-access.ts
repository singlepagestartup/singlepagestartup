import { criteria } from "../customer-work/utils";
import type { Service as Subject } from "../../index";

export class Service {
  constructor(protected readonly subject: Subject) {}
  async assertFulfillmentStaff(actorId: string, storeId: string) {
    const grants = await this.subject.storeAccess.grants({
      subjectId: actorId,
      storeId,
    });
    if (
      !grants.some(
        ({ variant }) =>
          variant === "crm-worker" ||
          this.subject.storeAccess.isManager(variant),
      )
    ) {
      throw new Error(
        "Permission error. Store staff access required to record fulfillment",
      );
    }
  }

  async assertStoreOrder(storeId: string, orderId: string) {
    const links = await this.subject.modules.ecommerce.storesToOrders.find(
      criteria({ storeId, orderId }),
    );
    if (
      !links.some((row) => row.storeId === storeId && row.orderId === orderId)
    )
      throw new Error("Not Found error. Order is unavailable in this store");
  }

  async read(actorId: string, storeId: string, orderId: string) {
    const { canReadCosts } = await this.subject.storeAccess.access(
      actorId,
      storeId,
    );
    const order = await this.subject.storeOrdersRead.storeOrder(
      storeId,
      orderId,
    );
    if (!order) {
      throw new Error("Not Found error. Order not found in this store");
    }
    return { order, canReadCosts };
  }
}
