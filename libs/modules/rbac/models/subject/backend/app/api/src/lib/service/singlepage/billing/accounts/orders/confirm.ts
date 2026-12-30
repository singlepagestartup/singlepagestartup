import type { IBankQuote } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { Service as WalletLocks } from "../../../../startup/billing/accounts/orders/wallet-locks";
import { Service as WalletOperationKey } from "../../../../startup/billing/accounts/orders/wallet-operation-key";
import { WalletPosting, type IQuoteScope, type ConfirmInput } from "./bank";

export abstract class Confirm extends WalletPosting {
  protected async post(
    actorId: string,
    c: ConfirmInput,
    scope: IQuoteScope,
    onConfirmed?: (quote: IBankQuote, transactionId: string) => Promise<void>,
  ) {
    const bank = this.subject.modules.ecommerce.storesToProducts.bank;
    const storeIds = c.storeId ? [c.storeId] : [];
    return new WalletLocks(this.subject).withLocks(
      {
        actorId,
        walletIds: [c.walletId],
        storeIds,
        operationKey: c.operationKey,
      },
      async () => {
        const result = await bank.confirm(
          {
            senderWalletId: c.walletId,
            quoteId: c.quoteId,
            operationKey: c.operationKey,
          },
          {
            authorize: async (q) => {
              if (
                q.operationType !== scope.operationType ||
                q.senderWalletId !== c.walletId ||
                q.payoutStoreId ||
                q.fundingStoreId ||
                q.purpose === "payout"
              ) {
                throw new Error(
                  "Permission error. The quote belongs to another operation",
                );
              }
              const source = await this.source(actorId, c, q.currencyId);
              if (
                source.sourceAssignmentId !== q.sourceAssignmentId ||
                source.sourceStoreId !== q.sourceStoreId
              ) {
                throw new Error(
                  "Permission error. The source assignment changed",
                );
              }
              await new WalletOperationKey(this.subject).verifyOperationKey(
                actorId,
                c.walletId,
                q.operationType,
                c.operationKey,
              );
            },
            beforePosting: async (q) => {
              await this.subject.modules.ecommerce.storesToBillingModuleWallets.lockWalletAssignments(
                [q.recipientWalletId],
              );
              if (q.senderWalletId !== q.recipientWalletId) {
                await this.checkRecipient(
                  q.recipientWalletId,
                  q.targetCurrencyId,
                );
              }
            },
            onPosted: async (transactionId) => {
              await this.subject.module.subjectsToBillingModuleTransactions.recordInitiator(
                actorId,
                transactionId,
              );
            },
            onExchangeOrder: async (orderId) => {
              await this.subject.module.subjectsToEcommerceModuleOrders.create({
                data: { subjectId: actorId, ecommerceModuleOrderId: orderId },
              });
            },
          },
        );
        // Keep the plan and the debit in one transaction, including receipt retries.
        await onConfirmed?.(result.quote, result.receipt.id);
        return {
          receiptId: result.receipt.id,
          orderId: result.orderId ?? undefined,
        };
      },
    );
  }
}
