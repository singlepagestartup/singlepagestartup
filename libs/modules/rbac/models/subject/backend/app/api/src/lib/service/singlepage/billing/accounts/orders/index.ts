import { WorkPayment } from "../../../../startup/billing/work-payment";
import { isDeepStrictEqual } from "node:util";
import type {
  IWalletCommand,
  IWalletCommandResults,
} from "@sps/rbac/models/subject/sdk/model";
import type {
  IPaidFulfillmentEffect,
  Service as Proceed,
} from "../../../ecommerce/order/proceed";
import { criteria, inIds } from "../../../ecommerce/customer-work/utils";
import { walletProductRoleScope } from "../../../ecommerce/order/product-roles";
import type { WalletAccess, AccountServices } from "../access";

type Command = Extract<
  IWalletCommand,
  {
    operation:
      | "pay"
      | "preparePayment"
      | "checkoutOptions"
      | "cancelSubscriptionRenewal"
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

  private async subscriptionTerms(orderId: string, interval?: string) {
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
  private async workReceipts(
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
            customerId: actorId,
            payerWalletId: wallet.id,
            orderId: c.orderId,
            currencyId: c.currencyId,
            offerId: c.offerId,
          });
          prepared.push({ ...this.previewRow(q), bankOffers });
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
      case "preparePayment": {
        await this.access.buyer(actorId, c.orderId);
        await this.access.wallet(actorId, c.walletId);
        const q = await settlement.prepare({
          customerId: actorId,
          payerWalletId: c.walletId,
          orderId: c.orderId,
          currencyId: c.currencyId,
          offerId: c.offerId,
          subscriptionSnapshot: () =>
            walletProductRoleScope(this.subject, c.orderId),
        });
        const subscription = await this.subscriptionTerms(
          c.orderId,
          q.interval,
        );
        return {
          ...this.previewRow(q),
          paymentIntentId: q.id,
          orderId: q.orderId,
          currencyId: q.currencyId,
          amount: q.amount,
          storeTitle: q.storeTitle,
          expiresAt: q.expiresAt,
          ...subscription,
        };
      }
      case "pay": {
        let effect: IPaidFulfillmentEffect | undefined;
        const receipt = await this.subject.repository.withWalletLocks(
          [c.walletId, "operation:" + actorId + ":" + c.operationKey],
          () =>
            this.subject.repository.withSubjectLock(
              { subjectId: actorId },
              async () => {
                await this.access.buyer(actorId, c.orderId);
                await this.access.wallet(actorId, c.walletId);
                let subscription = false;
                return settlement.pay(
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
                      subscription = Boolean(quote.interval);
                      await this.access.verifyOperationKey(
                        actorId,
                        c.walletId,
                        "checkout",
                        c.operationKey,
                      );
                      await this.access.buyer(actorId, c.orderId);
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
                          await this.access.buyer(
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
                    onPaid: async (orderId) => {
                      effect = await this.proceed.fulfillPaidOrderInTransaction(
                        {
                          orderId,
                          subjectId: actorId,
                        },
                      );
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
      case "cancelSubscriptionRenewal":
        return this.subject.ecommerceModuleOrderCancelSubscriptionRenewal({
          subjectId: actorId,
          orderId: c.orderId,
        });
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
          permittedWorkReceiptIds: c.storeId
            ? (await this.workReceipts(c.storeId, c.orderId)).map(
                (row) => row.id,
              )
            : [],
        });
        const rows = history.items.map((row) => ({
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
      case "allocate": {
        await this.access.store(actorId, c.storeId);
        const allocation = this.ecommerce.ordersToBillingModuleTransactions;
        const receipt =
          await this.subject.modules.billing.transaction.findByIdReceipt({
            id: c.transactionId,
          });
        if (!receipt) throw new Error("Permission error. Receipt unavailable");
        if (c.purpose === "work-expense") {
          await this.access.seller(actorId, c.storeId, c.orderId);
          if (
            !(await this.workReceipts(c.storeId, c.orderId, receipt.id)).some(
              (row) => row.id === receipt.id,
            )
          )
            throw new Error(
              "Permission error. Work receipt unavailable for this Store and order",
            );
        } else {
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
          await this.access.wallet(actorId, post.senderWalletId);
          const recipient =
            await this.subject.module.subjectsToBillingModuleWallets.forWallet(
              post.recipientWalletId,
            );
          if (!recipient)
            throw new Error("Permission error. Payout recipient unavailable");
          await this.access.buyer(recipient.subjectId, c.orderId);
        }
        const { operation, storeId, ...entry } = c;
        const row = await allocation.allocate(entry);
        return { id: row.id };
      }
    }
  }
}
