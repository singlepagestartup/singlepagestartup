import { WorkPayment } from "../../../../startup/billing/work-payment";
import { isDeepStrictEqual } from "node:util";
import type {
  checkoutWalletOptionsSchema,
  prepareWalletPaymentSchema,
  prepareStoreWalletPaymentSchema,
  confirmWalletPaymentSchema,
  confirmStoreWalletPaymentSchema,
  cancelSubscriptionRenewalSchema,
  orderPaymentsSchema,
  storeOrderPaymentsSchema,
  allocateOrderPayoutSchema,
  recordOrderWorkExpenseSchema,
  IWalletResults,
} from "@sps/rbac/models/subject/sdk/model";
import type {
  IPaidFulfillmentEffect,
  Service as Proceed,
} from "../../../ecommerce/order/proceed";
import { criteria, inIds } from "../../../ecommerce/customer-work/utils";
import { walletProductRoleScope } from "../../../ecommerce/order/product-roles";
import type { z } from "zod";
import { AvailableWallets } from "../../../../startup/billing/accounts/access/available-wallets";
import { Buyer } from "../../../../startup/billing/accounts/access/buyer";
import { Seller } from "../../../../startup/billing/accounts/access/seller";
import { StoreWallet } from "../../../../startup/billing/accounts/access/store-wallet";
import { PersonalWallet } from "../../../../startup/billing/accounts/access/personal-wallet";
import { type AccountServices } from "../../../../startup/billing/accounts/access";
import {
  WalletLocks,
  WalletOperationKey,
  SettlementSource,
} from "../../../../startup/billing/accounts/orders/locks";

abstract class WalletOrder {
  constructor(
    protected readonly subject: AccountServices,
    protected readonly proceed: Pick<
      Proceed,
      "fulfillPaidOrderInTransaction" | "dispatchPaidEffects"
    >,
  ) {}
  protected get ecommerce() {
    return this.subject.modules.ecommerce;
  }

  protected async subscriptionTerms(orderId: string, interval?: string) {
    if (!interval) {
      return {};
    }
    const order = await this.ecommerce.order.findById({ id: orderId });
    return {
      interval,
      startsWalletSubscription: Boolean(
        order && !order.subscriptionSourceOrderId,
      ),
    };
  }

  protected previewRow(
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
  protected async workReceipts(
    storeId: string,
    orderId: string,
    candidateId?: string,
  ) {
    const [tasks, work, allocations] = await Promise.all([
      this.subject.modules.ecommerce.ordersToCrmModuleTasks.find(
        criteria({ orderId }),
      ),
      this.ecommerce.order.work.findByOrder(orderId),
      this.ecommerce.ordersToBillingModuleTransactions.findAllocations({
        orderId,
        variants: ["work-expense"],
      }),
    ]);
    const taskIds = new Set(tasks.map((task) => task.taskId));
    if (work?.storeId === storeId) taskIds.add(work.taskId);
    const receipts = this.subject.module.subjectsToBillingModuleTransactions;
    const allocated = new Set(allocations.map((row) => row.transactionId));
    const [taskReceipts, funded] = await Promise.all([
      receipts.forTasks(storeId, [...taskIds]),
      receipts.byTransactionIds(
        storeId,
        candidateId ? [...allocated, candidateId] : [...allocated],
      ),
    ]);
    return [
      ...taskReceipts,
      ...funded.filter(
        (row) => allocated.has(row.id) || row.workFunding?.orderId === orderId,
      ),
    ];
  }

  protected get settlement() {
    return this.ecommerce.order.walletSettlement;
  }
}
export class CheckoutWalletOptions extends WalletOrder {
  async execute(
    actorId: string,
    c: z.infer<typeof checkoutWalletOptionsSchema>,
  ) {
    await new Buyer(this.subject).check(actorId, c.orderId);
    const options = await this.settlement.options({
      orderId: c.orderId,
      currencyId: c.currencyId,
    });
    if (!options?.settlementWalletId) return null;
    const sources = await new AvailableWallets(this.subject).read(
      actorId,
      async ({ walletId, storeId, currencyId }) => {
        if (
          walletId === options.settlementWalletId ||
          (currencyId && currencyId !== c.currencyId)
        ) {
          return false;
        }
        const parent = storeId ? "/ecommerce-module/stores/" + storeId : "";
        const base =
          "/api/rbac/subjects/" +
          actorId +
          parent +
          "/billing-module/wallets/" +
          walletId +
          "/orders/" +
          c.orderId +
          "/payments/";
        const allowed = await Promise.all(
          ["prepare", "confirm"].map((action) =>
            this.subject.isAuthorizedService.canPerform(actorId, {
              type: "HTTP",
              method: "POST",
              route: base + action,
            }),
          ),
        );
        return allowed.every(Boolean);
      },
    );
    const payers = new Map(sources.map((row) => [row.walletId, row.storeId]));
    if (!payers.size) {
      return null;
    }
    const wallets = await this.subject.modules.billing.wallet.find(
      inIds("id", [...payers.keys()]),
    );
    const prepared: NonNullable<IWalletResults["checkoutOptions"]>["wallets"] =
      [];
    const servicing = await this.ecommerce.storesToBillingModuleWallets.current(
      {
        walletIds: [options.settlementWalletId, ...payers.keys()],
        role: "servicing",
      },
    );
    const recipient = servicing.find(
      (row) => row.walletId === options.settlementWalletId,
    );
    if (!recipient) {
      return null;
    }
    const clients = new Set(
      servicing
        .filter((row) => row.storeId === recipient.storeId)
        .map((row) => row.walletId),
    );
    const versions = await this.ecommerce.storesToProducts.bank.forStore(
      recipient.storeId,
    );
    const bankOffers = versions
      .filter(
        (v) =>
          v.baseCurrencyId === v.quoteCurrencyId &&
          v.baseCurrencyId === c.currencyId,
      )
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
          storeId: payers.get(wallet.id),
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
      const q = await this.settlement.preview({
        customerId: actorId,
        payerWalletId: wallet.id,
        orderId: c.orderId,
        currencyId: c.currencyId,
        offerId: c.offerId,
      });
      prepared.push({
        ...this.previewRow(q),
        storeId: payers.get(wallet.id),
        bankOffers,
      });
    }
    const subscription = await this.subscriptionTerms(
      c.orderId,
      options.interval,
    );
    return {
      storeId: options.storeId,
      storeTitle: options.storeTitle,
      currencyId: options.currencyId,
      amount: options.amount,
      wallets: prepared,
      ...subscription,
    };
  }
}
abstract class PreparePayment extends WalletOrder {
  protected async prepare(
    actorId: string,
    c: z.infer<typeof prepareWalletPaymentSchema> & { storeId?: string },
  ) {
    await new Buyer(this.subject).check(actorId, c.orderId);
    const payerAssignmentId = await new SettlementSource(this.subject).check(
      actorId,
      c.walletId,
      c.storeId,
      c.currencyId,
    );
    const q = await this.settlement.prepare({
      payerAssignmentId,
      payerStoreId: c.storeId,
      customerId: actorId,
      payerWalletId: c.walletId,
      orderId: c.orderId,
      currencyId: c.currencyId,
      offerId: c.offerId,
      subscriptionSnapshot: () =>
        walletProductRoleScope(this.subject, c.orderId),
    });
    const subscription = await this.subscriptionTerms(c.orderId, q.interval);
    return {
      ...this.previewRow(q),
      paymentIntentId: q.id,
      orderId: q.orderId,
      storeId: q.storeId,
      currencyId: q.currencyId,
      amount: q.amount,
      storeTitle: q.storeTitle,
      expiresAt: q.expiresAt,
      ...subscription,
    };
  }
}
export class PrepareWalletPayment extends PreparePayment {
  async execute(
    actorId: string,
    c: z.infer<typeof prepareWalletPaymentSchema>,
  ) {
    return this.prepare(actorId, { ...c, storeId: undefined });
  }
}
export class PrepareStoreWalletPayment extends PreparePayment {
  async execute(
    actorId: string,
    c: z.infer<typeof prepareStoreWalletPaymentSchema>,
  ) {
    return this.prepare(actorId, { ...c, storeId: c.storeId });
  }
}
abstract class ConfirmPayment extends WalletOrder {
  protected async confirm(
    actorId: string,
    c: z.infer<typeof confirmWalletPaymentSchema> & { storeId?: string },
  ) {
    let effect: IPaidFulfillmentEffect | undefined;
    const receipt = await new WalletLocks(this.subject).withLocks(
      {
        actorId,
        walletIds: [c.walletId],
        storeIds: c.storeId ? [c.storeId] : [],
        operationKey: c.operationKey,
      },
      () =>
        this.subject.repository.withSubjectLock(
          { subjectId: actorId },
          async () => {
            await this.subject.module.subjectsToEcommerceModuleOrders.lockBuyer(
              actorId,
              c.orderId,
            );
            await new Buyer(this.subject).check(actorId, c.orderId);
            const payerAssignmentId = await new SettlementSource(
              this.subject,
            ).check(actorId, c.walletId, c.storeId, c.currencyId);
            let subscription = false;
            return this.settlement.pay(
              {
                customerId: actorId,
                payerWalletId: c.walletId,
                orderId: c.orderId,
                currencyId: c.currencyId,
                operationKey: c.operationKey,
                paymentIntentId: c.paymentIntentId,
              },
              {
                authorize: async (quote) => {
                  if (
                    quote.payerAssignmentId !== payerAssignmentId ||
                    quote.payerStoreId !== c.storeId ||
                    quote.payerWalletId !== c.walletId ||
                    quote.orderId !== c.orderId ||
                    quote.currencyId !== c.currencyId
                  ) {
                    throw new Error(
                      "Permission error. Payment intent belongs to another account",
                    );
                  }
                  subscription = Boolean(quote.interval);
                  await new WalletOperationKey(this.subject).verifyOperationKey(
                    actorId,
                    c.walletId,
                    "checkout",
                    c.operationKey,
                  );
                  await new Buyer(this.subject).check(actorId, c.orderId);
                  if (subscription) {
                    const order = await this.ecommerce.order.findById({
                      id: c.orderId,
                    });
                    if (order?.type === "cart") {
                      const [intent, scope] = await Promise.all([
                        this.ecommerce.order.paymentIntent.findById({
                          id: quote.id,
                        }),
                        walletProductRoleScope(this.subject, c.orderId),
                      ]);
                      if (
                        !isDeepStrictEqual(
                          intent?.checkoutMetadata?.walletSubscription,
                          scope,
                        )
                      ) {
                        throw new Error(
                          "Conflict error. Subscription access changed. Prepare payment again",
                        );
                      }
                    }
                    if (
                      order?.type === "cart" &&
                      order.subscriptionSourceOrderId
                    ) {
                      await this.ecommerce.order.lockForLifecycle({
                        id: order.subscriptionSourceOrderId,
                      });
                      const source = await this.ecommerce.order.findById({
                        id: order.subscriptionSourceOrderId,
                      });
                      await this.subject.module.subjectsToEcommerceModuleOrders.lockBuyer(
                        actorId,
                        order.subscriptionSourceOrderId,
                      );
                      await new Buyer(this.subject).check(
                        actorId,
                        order.subscriptionSourceOrderId,
                      );
                      if (
                        !source ||
                        source.subscriptionRevokedAt ||
                        source.subscriptionPeriodInvoiceId !==
                          order.subscriptionSourceInvoiceId ||
                        !["delivering", "delivered", "expired"].includes(
                          source.status,
                        )
                      ) {
                        throw new Error(
                          "Conflict error. Source subscription no longer permits another paid period",
                        );
                      }
                    }
                  }
                },
                onPaid: async (orderId, transactionId) => {
                  await this.subject.module.subjectsToBillingModuleTransactions.recordInitiator(
                    actorId,
                    transactionId,
                  );
                  effect = await this.proceed.fulfillPaidOrderInTransaction({
                    orderId,
                    subjectId: actorId,
                  });
                  if (subscription && !effect) {
                    throw new Error(
                      "Conflict error. The paid wallet subscription period could not be accepted",
                    );
                  }
                },
              },
            );
          },
        ),
    );
    await this.ecommerce.order.deliverConfirmedWork(c.orderId);
    if (effect) await this.proceed.dispatchPaidEffects(effect);
    return {
      receiptId: receipt.id,
      orderId: c.orderId,
      paymentIntentId: c.paymentIntentId,
    };
  }
}
export class ConfirmWalletPayment extends ConfirmPayment {
  async execute(
    actorId: string,
    c: z.infer<typeof confirmWalletPaymentSchema>,
  ) {
    return this.confirm(actorId, { ...c, storeId: undefined });
  }
}
export class ConfirmStoreWalletPayment extends ConfirmPayment {
  async execute(
    actorId: string,
    c: z.infer<typeof confirmStoreWalletPaymentSchema>,
  ) {
    return this.confirm(actorId, { ...c, storeId: c.storeId });
  }
}
export class CancelSubscriptionRenewal extends WalletOrder {
  async execute(
    actorId: string,
    c: z.infer<typeof cancelSubscriptionRenewalSchema>,
  ) {
    await new Buyer(this.subject).check(actorId, c.orderId);
    return this.subject.ecommerceModuleOrderCancelSubscriptionRenewal({
      subjectId: actorId,
      orderId: c.orderId,
    });
  }
}
abstract class PaymentHistory extends WalletOrder {
  protected async history(
    actorId: string,
    c: { orderId: string; storeId?: string },
  ) {
    let soleSeller = false;
    if (c.storeId) {
      await new Seller(this.subject).check(actorId, c.storeId, c.orderId);
      const links = await this.ecommerce.storesToOrders.find(
        criteria({ orderId: c.orderId }),
      );
      soleSeller =
        links.length > 0 && links.every((link) => link.storeId === c.storeId);
    } else {
      await new Buyer(this.subject).check(actorId, c.orderId);
    }
    const history = await this.settlement.history({
      orderId: c.orderId,
      includeExpenses: Boolean(c.storeId),
      sellerStoreId: c.storeId,
      soleSeller,
      permittedWorkReceiptIds: c.storeId
        ? (await this.workReceipts(c.storeId, c.orderId)).map((row) => row.id)
        : [],
    });
    const initiators =
      await this.subject.module.subjectsToBillingModuleTransactions.initiators(
        history.items.flatMap((row) =>
          row.transactionId ? [row.transactionId] : [],
        ),
      );
    const rows = history.items.map((row) => ({
      initiatorId: row.transactionId
        ? initiators.get(row.transactionId)
        : undefined,
      id: row.id,
      receiptId: row.transactionId ?? row.invoiceId ?? row.id,
      purpose: row.purpose,
      source: row.source,
      invoiceId: row.invoiceId,
      transactionId: row.transactionId,
      provider: row.provider,
      providerPaymentId: row.providerPaymentId,
      providerPayments: row.providerPayments,
      providerChargeId: row.providerChargeId,
      providerBalanceTransactionId: row.providerBalanceTransactionId,
      amount: row.amount,
      currencyId: row.currencyId,
      originalReceiptId: row.originalReceiptId,
      exchangeTerms: row.exchangeTerms,
      feePayer: row.feePayer,
      feeRecipientStoreId: row.feeRecipientStoreId,
      refundedAmount: row.refundedAmount,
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
}
export class OrderPayments extends PaymentHistory {
  async execute(actorId: string, c: z.infer<typeof orderPaymentsSchema>) {
    return this.history(actorId, { orderId: c.orderId });
  }
}
export class StoreOrderPayments extends PaymentHistory {
  async execute(actorId: string, c: z.infer<typeof storeOrderPaymentsSchema>) {
    return this.history(actorId, { orderId: c.orderId, storeId: c.storeId });
  }
}
export class AllocateOrderPayout extends WalletOrder {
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
export class RecordOrderWorkExpense extends WalletOrder {
  async execute(
    actorId: string,
    c: z.infer<typeof recordOrderWorkExpenseSchema>,
  ) {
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

        if (
          !(await this.workReceipts(c.storeId, c.orderId, receipt.id)).some(
            (row) => row.id === receipt.id,
          )
        )
          throw new Error(
            "Permission error. Work receipt unavailable for this Store and order",
          );

        const { transactionId, orderId, orderLineId, amount, currencyId } = c;
        const entry = {
          transactionId,
          orderId,
          orderLineId,
          amount,
          currencyId,
        };
        const row = await allocation.allocate({
          ...entry,
          purpose: "work-expense",
        });
        return { id: row.id };
      },
    );
  }
}
