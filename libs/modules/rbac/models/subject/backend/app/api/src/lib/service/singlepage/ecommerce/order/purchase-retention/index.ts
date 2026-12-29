import type { Service as Subject } from "../../../index";
import {
  purchaseOperationType,
  purchaseRetentionMs,
} from "../purchase-attempt";

const settled = [
  "paid",
  "approving",
  "packaging",
  "delivering",
  "delivered",
  "completed",
  "expired",
  "canceled",
];

export class PurchaseRetention {
  constructor(
    private readonly subject: Pick<
      Subject,
      "module" | "modules" | "repository" | "storeOrdersRead"
    >,
  ) {}

  async execute() {
    const { repository, module, modules } = this.subject;
    const now = new Date();
    const scope = {
      type: purchaseOperationType,
      settled,
      inactiveBefore: new Date(now.getTime() - purchaseRetentionMs),
      limit: 100,
    };
    const candidates =
      await this.subject.storeOrdersRead.purchaseRetentionCandidates(scope);
    for (const candidate of candidates) {
      await repository.inTransaction(async () => {
        if (candidate.orderId) {
          await modules.ecommerce.order.lockForLifecycle({
            id: candidate.orderId,
          });
        }
        // Checkout may have attached a payment while cleanup waited for the order.
        const [current] =
          await this.subject.storeOrdersRead.purchaseRetentionCandidates({
            ...scope,
            id: candidate.id,
          });
        if (!current) {
          return;
        }
        // Abandoned carts have already had the full retry window. Settled
        // purchases keep the original invoice available for another 30 days.
        const expired = current.status && !settled.includes(current.status);
        await module.action.retireOperation({
          id: current.id,
          type: purchaseOperationType,
          expiresAt: expired
            ? now
            : new Date(now.getTime() + purchaseRetentionMs),
        });
      });
    }
  }
}
