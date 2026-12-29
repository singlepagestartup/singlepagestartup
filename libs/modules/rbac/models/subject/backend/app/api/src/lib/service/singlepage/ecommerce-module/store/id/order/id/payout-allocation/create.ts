import type { allocateOrderPayoutSchema } from "@sps/rbac/models/subject/sdk/model";
import { criteria } from "../../../../../../ecommerce/customer-work/utils";
import type { z } from "zod";
import { Seller } from "../../../../../../../startup/billing/accounts/access/seller";
import { StoreWallet } from "../../../../../../../startup/billing/accounts/access/store-wallet";
import { PersonalWallet } from "../../../../../../../startup/billing/accounts/access/personal-wallet";
import { Service as WalletLocks } from "../../../../../../../startup/billing/accounts/orders/wallet-locks";
import { WalletOrder } from "../../../../../../billing/accounts/orders/order";

export class Service extends WalletOrder {
  async execute(actorId: string, c: z.infer<typeof allocateOrderPayoutSchema>) {
    return new WalletLocks(this.subject).withLocks(
      { actorId, storeIds: [c.storeId], walletIds: [] },
      async () => {
        await new Seller(this.subject).check(actorId, c.storeId, c.orderId);
        const allocation = this.ecommerce.ordersToBillingModuleTransactions;
        const receipt =
          await this.subject.modules.billing.transaction.findByIdReceipt({
            id: c.transactionId,
          });
        if (!receipt) throw new Error("Permission error. Receipt unavailable");

        const post = receipt.walletPosting;
        if (post?.operationType !== "payout")
          throw new Error("Validation error. Select a posted payout");
        const quote = (
          await this.ecommerce.storesToProducts.bank.acceptedForReceipts([
            receipt.id,
          ])
        ).get(receipt.id);
        if (quote?.payoutStoreId !== c.storeId || !quote.payoutAssignmentId) {
          throw new Error(
            "Permission error. Payout was funded by another Store",
          );
        }

        await this.ecommerce.storesToBillingModuleWallets.lockWalletAssignments(
          [post.senderWalletId, post.recipientWalletId],
        );
        const sources = await new StoreWallet(this.subject).check(
          actorId,
          c.storeId,
          post.senderWalletId,
          c.currencyId,
        );
        if (!sources.some((row) => row.id === quote.payoutAssignmentId)) {
          throw new Error("Permission error. The payout assignment changed");
        }
        const buyers =
          await this.subject.module.subjectsToEcommerceModuleOrders.find(
            criteria({ ecommerceModuleOrderId: c.orderId }),
          );
        const recipients = await Promise.all(
          buyers.map((link) =>
            new PersonalWallet(this.subject).read(link.subjectId),
          ),
        );
        if (
          !recipients
            .flat()
            .some((row) => row.billingModuleWalletId === post.recipientWalletId)
        ) {
          throw new Error(
            "Permission error. The payout recipient must be the buyer",
          );
        }

        const { transactionId, orderId, orderLineId, amount, currencyId } = c;
        const entry = {
          transactionId,
          orderId,
          orderLineId,
          amount,
          currencyId,
        };
        const row = await allocation.allocate({ ...entry, purpose: "payout" });
        return { id: row.id };
      },
    );
  }
}
