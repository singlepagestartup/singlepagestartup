import type { AccessServices } from "./index";
import { StoreOwner } from "../../../../startup/billing/accounts/access/store-owner";
import { criteria } from "../../../ecommerce/customer-work/utils";

export class Seller {
  constructor(protected readonly subject: AccessServices) {}

  async check(actorId: string, storeId: string, orderId: string) {
    await new StoreOwner(this.subject).check(actorId, storeId);
    const [grants, order] = await Promise.all([
      this.subject.modules.ecommerce.storesToOrders.find(
        criteria({ storeId, orderId }),
      ),
      this.subject.modules.ecommerce.order.findById({ id: orderId }),
    ]);
    if (!grants.length || !order) {
      throw new Error("Permission error. Order unavailable in this Store");
    }
  }
}
