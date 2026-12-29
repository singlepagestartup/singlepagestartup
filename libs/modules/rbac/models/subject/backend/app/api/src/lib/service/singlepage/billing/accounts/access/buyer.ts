import type { AccessServices } from "./index";
import { criteria } from "../../../ecommerce/customer-work/utils";

export class Buyer {
  constructor(protected readonly subject: AccessServices) {}

  async check(actorId: string, orderId: string) {
    const [grant, order] = await Promise.all([
      this.subject.module.subjectsToEcommerceModuleOrders.find(
        criteria({ subjectId: actorId, ecommerceModuleOrderId: orderId }),
      ),
      this.subject.modules.ecommerce.order.findById({ id: orderId }),
    ]);
    if (!grant.length || !order) {
      throw new Error("Permission error. Purchase unavailable");
    }
  }
}
