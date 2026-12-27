import { StoreWallet } from "../../../../startup/billing/accounts/access/store-wallet";
import { Service as WalletLocks } from "../../../../startup/billing/accounts/orders/wallet-locks";
import { Service as WalletOperationKey } from "../../../../startup/billing/accounts/orders/wallet-operation-key";
import { WalletPosting, type IQuoteScope, type ConfirmInput } from "./bank";

export abstract class Confirm extends WalletPosting {
  protected async post(actorId: string, c: ConfirmInput, scope: IQuoteScope) {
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
                q.payoutStoreId !== scope.payoutStoreId ||
                q.fundingStoreId !== scope.fundingStoreId ||
                (q.purpose === "payout") !== Boolean(scope.payoutStoreId)
              ) {
                throw new Error(
                  "Permission error. The quote belongs to another operation",
                );
              }
              const source = await this.source(
                actorId,
                c,
                q.currencyId,
                q.targetCurrencyId,
                scope,
              );
              if (
                source.sourceAssignmentId !== q.sourceAssignmentId ||
                source.sourceStoreId !== q.sourceStoreId ||
                source.targetAssignmentId !== q.targetAssignmentId
              ) {
                throw new Error(
                  "Permission error. The source assignment changed",
                );
              }
              if (scope.payoutStoreId) {
                const accounts = await new StoreWallet(this.subject).read(
                  scope.payoutStoreId,
                  c.walletId,
                  q.currencyId,
                );
                if (
                  !accounts.some(
                    (row) =>
                      row.id === q.payoutAssignmentId &&
                      (row.role === "revenue" ||
                        row.role === "bank-settlement"),
                  )
                ) {
                  throw new Error(
                    "Permission error. The payout assignment changed",
                  );
                }
              }
              await new WalletOperationKey(this.subject).verifyOperationKey(
                actorId,
                c.walletId,
                scope.payoutStoreId ? "payout" : q.operationType,
                c.operationKey,
              );
            },
            beforePosting: async (q) => {
              await this.subject.modules.ecommerce.storesToBillingModuleWallets.lockWalletAssignments(
                [q.recipientWalletId],
              );
              await this.checkRecipient(
                q.recipientWalletId,
                q.targetCurrencyId,
              );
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
        return {
          receiptId: result.receipt.id,
          orderId: result.orderId ?? undefined,
        };
      },
    );
  }
}
