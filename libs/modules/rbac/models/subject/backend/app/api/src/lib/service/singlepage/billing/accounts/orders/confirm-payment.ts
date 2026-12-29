import { isDeepStrictEqual } from "node:util";
import type { confirmWalletPaymentSchema } from "@sps/rbac/models/subject/sdk/model";
import type {
  IPaidFulfillmentEffect,
  Service as Proceed,
} from "../../../ecommerce/order/proceed";
import { walletProductRoleScope } from "../../../ecommerce/order/product-roles";
import type { z } from "zod";
import { Buyer } from "../../../../startup/billing/accounts/access/buyer";
import { type AccountServices } from "../../../../startup/billing/accounts/access";
import { Service as WalletLocks } from "../../../../startup/billing/accounts/orders/wallet-locks";
import { Service as WalletOperationKey } from "../../../../startup/billing/accounts/orders/wallet-operation-key";
import { Service as SettlementSource } from "../../../../startup/billing/accounts/orders/settlement-source";
import { WalletOrder } from "./order";

export abstract class ConfirmPayment extends WalletOrder {
  constructor(
    subject: AccountServices,
    protected readonly proceed: Pick<
      Proceed,
      "fulfillPaidOrderInTransaction" | "dispatchPaidEffects"
    >,
  ) {
    super(subject);
  }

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
