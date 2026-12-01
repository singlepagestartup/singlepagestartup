import { WorkPayment } from "../work-payment";
import type {
  IWalletCommand,
  IWalletCommandResults,
} from "@sps/rbac/models/subject/sdk/model";
import type {
  IPaidFulfillmentEffect,
  Service as Proceed,
} from "../../ecommerce/order/proceed";
import { criteria, inIds } from "../../ecommerce/customer-work/utils";
import type { WalletAccess, AccountServices } from "./access";

type Command = Extract<
  IWalletCommand,
  {
    operation:
      | "pay"
      | "refund"
      | "preparePayment"
      | "checkoutOptions"
      | "orderPayments"
      | "allocate";
  }
>;
export class AccountOrders {
  constructor(
    private readonly subject: AccountServices,
    private readonly access: WalletAccess,
    private readonly proceed: Pick<
      Proceed,
      "fulfillPaidOrderInTransaction" | "dispatchPaidEffects"
    >,
  ) {}
  private get ecommerce() {
    return this.subject.modules.ecommerce;
  }
  private previewRow(
    q: Awaited<
      ReturnType<
        AccountServices["modules"]["ecommerce"]["order"]["walletSettlement"]["preview"]
      >
    >,
  ) {
    return {
      walletId: q.payerWalletId,
      totalDebit: q.debit,
      netCredit: q.credit,
      fees: q.charges.map(
        ({
          amount,
          currencyId,
          payer,
          recipientWalletId,
          formula,
          quantity,
          refundable,
          recipientStoreId,
          offerId,
        }) => ({
          amount,
          currencyId,
          payer,
          recipientWalletId,
          formula,
          quantity,
          refundable,
          recipientStoreId,
          offerId,
        }),
      ),
    };
  }
  async execute(actorId: string, c: Command) {
    const settlement = this.ecommerce.order.walletSettlement;
    switch (c.operation) {
      case "checkoutOptions": {
        await this.access.buyer(actorId, c.orderId);
        const options = await settlement.options({
          orderId: c.orderId,
          currencyId: c.currencyId,
        });
        if (!options?.settlementWalletId) return null;
        const owners =
          await this.subject.module.subjectsToBillingModuleWallets.accessible(
            actorId,
          );
        const eligible = owners.filter(
          (o) => o.billingModuleWalletId !== options.settlementWalletId,
        );
        const wallets = eligible.length
          ? await this.subject.modules.billing.wallet.find(
              inIds(
                "id",
                eligible.map((o) => o.billingModuleWalletId),
              ),
            )
          : [];
        const payers = new Map(
          eligible.map((o) => [o.billingModuleWalletId, o.subjectId]),
        );
        const prepared: NonNullable<
          IWalletCommandResults["checkoutOptions"]
        >["wallets"] = [];
        const servicing =
          await this.ecommerce.storesToBillingModuleWallets.current({
            walletIds: [options.settlementWalletId, ...payers.keys()],
            role: "servicing",
          });
        const recipient = servicing.find(
          (row) =>
            row.walletId === options.settlementWalletId &&
            row.ownerId === options.settlementOwnerId,
        );
        if (!recipient) {
          return null;
        }
        const clients = new Set(
          servicing
            .filter(
              (row) =>
                row.storeId === recipient.storeId &&
                row.ownerId === payers.get(row.walletId),
            )
            .map((row) => row.walletId),
        );
        const versions = await this.ecommerce.storesToProducts.bank.forStore(
          recipient.storeId,
        );
        const bankOffers = versions
          .filter((v) => !v.pairId && v.baseCurrencyId === c.currencyId)
          .map(({ offerId, sku }) => ({ offerId, sku }));
        for (const wallet of wallets) {
          if (
            !wallet.allowedCurrencyIds?.includes(c.currencyId) ||
            !clients.has(wallet.id)
          ) {
            continue;
          }
          if (!c.offerId) {
            prepared.push({
              walletId: wallet.id,
              totalDebit: options.amount,
              netCredit: options.amount,
              fees: [],
              bankOffers,
            });
            continue;
          }
          if (!bankOffers.some((v) => v.offerId === c.offerId)) {
            continue;
          }
          const q = await settlement.preview({
            actorId,
            payerId: payers.get(wallet.id)!,
            payerWalletId: wallet.id,
            orderId: c.orderId,
            currencyId: c.currencyId,
            offerId: c.offerId,
          });
          prepared.push({ ...this.previewRow(q), bankOffers });
        }
        return {
          storeId: options.storeId,
          storeTitle: options.storeTitle,
          currencyId: options.currencyId,
          amount: options.amount,
          wallets: prepared,
        };
      }
      case "preparePayment": {
        await this.access.buyer(actorId, c.orderId);
        const owner = await this.access.wallet(actorId, c.walletId);
        const q = await settlement.prepare({
          actorId,
          payerId: owner.subjectId,
          payerWalletId: c.walletId,
          orderId: c.orderId,
          currencyId: c.currencyId,
          offerId: c.offerId,
        });
        return {
          ...this.previewRow(q),
          quoteId: q.id,
          orderId: q.orderId,
          currencyId: q.currencyId,
          amount: q.amount,
          storeTitle: q.storeTitle,
          expiresAt: q.expiresAt,
        };
      }
      case "pay": {
        let effect: IPaidFulfillmentEffect | undefined;
        const receipt = await this.subject.repository.withWalletLocks(
          [c.walletId],
          async () => {
            await this.access.buyer(actorId, c.orderId);
            const wallet = await this.access.wallet(actorId, c.walletId);
            return settlement.pay(
              {
                actorId,
                payerId: wallet.subjectId,
                payerWalletId: c.walletId,
                orderId: c.orderId,
                currencyId: c.currencyId,
                operationKey: c.operationKey,
                quoteId: c.quoteId,
              },
              {
                authorize: async () => {
                  await this.access.buyer(actorId, c.orderId);
                },
                onPaid: async (orderId) => {
                  effect = await this.proceed.fulfillPaidOrderInTransaction({
                    orderId,
                    subjectId: actorId,
                  });
                },
              },
            );
          },
        );
        if (effect) await this.proceed.dispatchPaidEffects(effect);
        return { receiptId: receipt.id, orderId: c.orderId };
      }
      case "refund": {
        const receipt = await settlement.refund(
          {
            actorId,
            storeId: c.storeId,
            orderId: c.orderId,
            transactionId: c.transactionId,
            amount: c.amount,
            operationKey: c.operationKey,
          },
          () => this.access.seller(actorId, c.storeId, c.orderId),
        );
        return { receiptId: receipt.id, orderId: c.orderId };
      }
      case "orderPayments": {
        let soleSeller = false;
        if (c.storeId) {
          await this.access.seller(actorId, c.storeId, c.orderId);
          const links = await this.ecommerce.storesToOrders.find(
            criteria({ orderId: c.orderId }),
          );
          soleSeller =
            links.length > 0 &&
            links.every((link) => link.storeId === c.storeId);
        } else {
          await this.access.buyer(actorId, c.orderId);
        }
        const history = await settlement.history({
          orderId: c.orderId,
          includeExpenses: Boolean(c.storeId),
          sellerStoreId: c.storeId,
          soleSeller,
        });
        const rows = history.items.map((row) => ({
          id: row.id,
          receiptId: row.transactionId ?? row.invoiceId ?? row.id,
          purpose: row.purpose,
          source: row.source,
          amount: row.amount,
          currencyId: row.currencyId,
          originalReceiptId: row.originalReceiptId,
          exchangeTerms: row.exchangeTerms,
          feePayer: row.feePayer,
          feeRecipientStoreId: row.feeRecipientStoreId,
          refundableAmount: row.refundableAmount,
          refundedAmount: row.refundedAmount,
          remainingRefundable: row.remainingRefundable,
        }));
        if (c.storeId) {
          const earlier = await new WorkPayment(this.subject).legacyExpenses(
            c.storeId,
            c.orderId,
          );
          return [...rows, ...earlier];
        }
        return rows;
      }
      case "allocate": {
        await this.access.store(actorId, c.storeId);
        const allocation = this.ecommerce.ordersToBillingModuleTransactions;
        const receipt = await this.subject.modules.billing.transaction.findById(
          { id: c.transactionId },
        );
        if (!receipt) throw new Error("Permission error. Receipt unavailable");
        if (c.purpose === "work-expense") {
          await this.access.seller(actorId, c.storeId, c.orderId);
          if (receipt.storeId !== c.storeId || !receipt.taskId)
            throw new Error("Permission error. Work receipt unavailable");
          const linked =
            await this.subject.modules.crm.tasksToEcommerceModuleOrders.find(
              criteria({ taskId: receipt.taskId, orderId: c.orderId }),
            );
          if (!linked.length)
            throw new Error(
              "Permission error. The task is unavailable for this order",
            );
        } else {
          const post = receipt.walletPosting;
          if (post?.operationType !== "transfer" || post.purpose !== "payout")
            throw new Error("Validation error. Select a posted payout");
          if (
            post.acceptedTerms.payoutStoreId !== c.storeId ||
            !post.acceptedTerms.payoutAssignmentId
          ) {
            throw new Error(
              "Permission error. Payout was funded by another Store",
            );
          }
          await this.access.wallet(actorId, post.senderWalletId);
          const holder =
            await this.subject.module.subjectsToEcommerceModuleOrders.find(
              criteria({
                subjectId: post.recipientId,
                ecommerceModuleOrderId: c.orderId,
              }),
            );
          if (!holder.length)
            throw new Error(
              "Permission error. Order is unavailable to the payout recipient",
            );
        }
        const { operation, storeId, ...entry } = c;
        const row = await allocation.allocate(entry);
        return { id: row.id };
      }
    }
  }
}
