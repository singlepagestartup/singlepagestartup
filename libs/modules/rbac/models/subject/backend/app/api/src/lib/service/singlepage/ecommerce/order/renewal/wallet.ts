import { Service as SettlementSource } from "../../../../startup/billing/accounts/orders/settlement-source";
import { Service as WalletLocks } from "../../../../startup/billing/accounts/orders/wallet-locks";
import { isDeepStrictEqual } from "node:util";
import Decimal from "decimal.js";
import type {
  IModel as IOrder,
  IWalletPurchaseQuote,
} from "@sps/ecommerce/models/order/sdk/model";
import { intervalEnd } from "@sps/ecommerce/models/order/backend/app/api/src/lib/service/singlepage/subscription-period/utils";
import type { IOfferCharge } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { BankPricing } from "@sps/ecommerce/relations/stores-to-products/backend/app/api/src/lib/service/startup/bank/pricing";
import { consistencyContext } from "@sps/shared-backend-api";
import type { Repository } from "../../../../../repository";
import type { SubjectServiceDependencies } from "../../../index";
import type { IPaidFulfillmentEffect, Service as Proceed } from "../proceed";
import { walletProductRoleScope } from "../product-roles";

const WalletAmount = Decimal.clone({ precision: 100 });
const renewableStatuses = ["delivering", "delivered", "expired"];

interface IConstructorProps {
  repository: Pick<Repository, "withSubjectLock" | "withWalletLocks">;
  service: SubjectServiceDependencies<"findById">;
  proceed: Pick<
    Proceed,
    "fulfillPaidOrderInTransaction" | "dispatchPaidEffects"
  >;
}

interface IScope {
  subjectId: string;
  source: IOrder;
}

function recurringLine(line: IOfferCharge) {
  return line.role === "product" || line.recurrence === "each";
}

function acceptedLine({
  offerId,
  productId,
  storeId,
  providerStoreId,
  role,
  recurrence,
  quantity,
  amount,
  formula,
  formulaVersion,
  inputs,
}: IOfferCharge) {
  return {
    offerId,
    productId,
    storeId,
    providerStoreId,
    role,
    recurrence,
    quantity,
    amount: new WalletAmount(amount).toFixed(),
    formula,
    formulaVersion,
    inputs,
  };
}

function sameBankTerms(
  previous: IWalletPurchaseQuote,
  next: IWalletPurchaseQuote,
  recurringLines: IOfferCharge[],
  recurringAmount: Decimal,
) {
  const { bank: accepted, charges: fees } = previous;
  const { bank: current } = next;
  if (!accepted && !current) {
    return (
      !fees.length &&
      !next.charges.length &&
      recurringAmount.eq(next.debit) &&
      recurringAmount.eq(next.credit)
    );
  }
  if (
    !accepted ||
    !current ||
    accepted.side !== "transfer" ||
    current.side !== "transfer" ||
    accepted.offerId !== current.offerId ||
    accepted.rate !== current.rate ||
    accepted.rate !== "1" ||
    accepted.currencyId !== current.currencyId ||
    accepted.targetCurrencyId !== current.targetCurrencyId ||
    accepted.sourcePrecision !== current.sourcePrecision ||
    accepted.targetPrecision !== current.targetPrecision ||
    accepted.senderAssignmentId !== current.senderAssignmentId ||
    accepted.recipientAssignmentId !== current.recipientAssignmentId
  ) {
    return false;
  }
  let principal = recurringAmount;
  for (const fee of fees) {
    if (
      !["fixed", "percentage"].includes(fee.kind) ||
      !["sender", "recipient"].includes(fee.payer) ||
      !["source", "target"].includes(fee.basis)
    ) {
      return false;
    }
    if (fee.orderLineId) {
      const line = recurringLines.find(
        ({ lineId }) => lineId === fee.orderLineId,
      );
      if (!line || !new WalletAmount(line.amount).eq(fee.amount)) {
        return false;
      }
      if (fee.payer === "sender") {
        principal = principal.minus(line.amount);
      }
    }
  }

  const projected = new BankPricing({
    fees,
    rate: accepted.rate,
    side: accepted.side,
    sourcePrecision: accepted.sourcePrecision,
    targetPrecision: accepted.targetPrecision,
    currencyId: accepted.currencyId,
    targetCurrencyId: accepted.targetCurrencyId,
  }).calculate(principal.toFixed(), "principal");
  if (
    !principal.eq(current.sourceAmount) ||
    !new WalletAmount(projected.debit).eq(next.debit) ||
    !new WalletAmount(projected.credit).eq(next.credit)
  ) {
    return false;
  }
  const feeTerms = (
    {
      id,
      orderLineId,
      amount,
      quantity,
      ...terms
    }: IWalletPurchaseQuote["charges"][number],
    quote: IWalletPurchaseQuote,
  ) => ({
    ...terms,
    ...(orderLineId && {
      lineOfferId: quote.lines.find(({ lineId }) => lineId === orderLineId)
        ?.offerId,
    }),
  });
  const expected = projected.charges.flatMap((fee, index) =>
    fee.amount !== "0"
      ? [
          {
            ...feeTerms(fees[index], previous),
            amount: fee.amount,
            quantity: fee.quantity,
          },
        ]
      : [],
  );
  const quoted = next.charges.map((fee) => ({
    ...feeTerms(fee, next),
    amount: new WalletAmount(fee.amount).toFixed(),
    quantity: new WalletAmount(fee.quantity).toFixed(),
  }));
  return isDeepStrictEqual(expected, quoted);
}

function sameTerms(previous: IWalletPurchaseQuote, next: IWalletPurchaseQuote) {
  const recurringLines = previous.lines.filter(recurringLine);
  const recurringAmount = recurringLines.reduce(
    (sum, line) => sum.plus(line.amount),
    new WalletAmount(0),
  );
  const orderedLines = (lines: IOfferCharge[]) =>
    lines
      .map(acceptedLine)
      .sort((left, right) => left.offerId.localeCompare(right.offerId));
  return (
    previous.currencyId === next.currencyId &&
    previous.payerWalletId === next.payerWalletId &&
    previous.payerAssignmentId === next.payerAssignmentId &&
    previous.payerStoreId === next.payerStoreId &&
    previous.interval === next.interval &&
    previous.storeId === next.storeId &&
    previous.recipientWalletId === next.recipientWalletId &&
    previous.destination !== undefined &&
    isDeepStrictEqual(previous.destination, next.destination) &&
    recurringAmount.eq(next.amount) &&
    isDeepStrictEqual(orderedLines(recurringLines), orderedLines(next.lines)) &&
    sameBankTerms(previous, next, recurringLines, recurringAmount)
  );
}

export class WalletRenewal {
  constructor(private readonly dependencies: IConstructorProps) {}

  async findOwnedPayment(subjectId: string, order: IOrder) {
    if (
      order.type !== "history" ||
      !order.subscriptionPeriodInvoiceId ||
      !order.subscriptionPeriodEndsAt
    ) {
      return;
    }
    const { service } = this.dependencies;
    const owners = await service.module.subjectsToEcommerceModuleOrders.find({
      params: {
        filters: {
          and: [
            { column: "ecommerceModuleOrderId", method: "eq", value: order.id },
          ],
        },
      },
    });
    if (
      !owners.length ||
      owners.some((owner) => owner.subjectId !== subjectId)
    ) {
      return;
    }
    const payment =
      await service.modules.ecommerce.order.walletSettlement.paidPurchase(
        order.id,
        order.subscriptionPeriodInvoiceId,
      );
    return payment?.terms.interval ? payment.terms : undefined;
  }

  private async eligiblePayment(
    { subjectId, source }: IScope,
    lockAncestors = false,
  ) {
    if (
      !source.subscriptionPeriodStartsAt ||
      !source.subscriptionPeriodEndsAt ||
      source.subscriptionScheduledEndsAt ||
      source.subscriptionRevokedAt ||
      !renewableStatuses.includes(source.status)
    ) {
      return;
    }
    const payment = await this.findOwnedPayment(subjectId, source);
    if (!payment?.interval) {
      return;
    }
    const deadline = new Date(source.subscriptionPeriodEndsAt);
    if (
      !Number.isFinite(deadline.getTime()) ||
      Date.now() >= intervalEnd(deadline, payment.interval).getTime()
    ) {
      return;
    }
    const { service } = this.dependencies;
    try {
      const current = await new SettlementSource(service).check(
        subjectId,
        payment.payerWalletId,
        payment.payerStoreId,
        payment.currencyId,
      );
      if (current !== payment.payerAssignmentId) {
        return;
      }
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.startsWith("Permission error.")
      ) {
        return;
      }
      throw error;
    }

    let order = source;
    const seen = new Set([source.id]);
    while (order.subscriptionSourceOrderId) {
      const {
        subscriptionSourceOrderId: parentId,
        subscriptionSourceInvoiceId,
      } = order;
      if (seen.has(parentId) || !subscriptionSourceInvoiceId) {
        return;
      }
      seen.add(parentId);
      const orders = service.modules.ecommerce.order;
      if (lockAncestors) {
        await orders.lockForLifecycle({ id: parentId });
      }
      const parent = await orders.findById({ id: parentId });
      if (
        !parent ||
        parent.subscriptionRevokedAt ||
        !renewableStatuses.includes(parent.status) ||
        parent.subscriptionPeriodInvoiceId !== subscriptionSourceInvoiceId
      ) {
        return;
      }
      const paid = await this.findOwnedPayment(subjectId, parent);
      if (
        paid?.payerWalletId !== payment.payerWalletId ||
        paid.payerAssignmentId !== payment.payerAssignmentId ||
        paid.payerStoreId !== payment.payerStoreId ||
        paid.currencyId !== payment.currencyId
      ) {
        return;
      }
      order = parent;
    }
    return payment;
  }

  private async previewNext(
    { subjectId, source }: IScope,
    next: IOrder,
    payment: IWalletPurchaseQuote,
  ) {
    if (
      next.type !== "cart" ||
      next.status !== "new" ||
      next.subscriptionPeriodInvoiceId ||
      next.subscriptionRevokedAt ||
      next.subscriptionSourceOrderId !== source.id ||
      next.subscriptionSourceInvoiceId !== source.subscriptionPeriodInvoiceId ||
      next.subscriptionSourceInterval !== payment.interval
    ) {
      return;
    }
    const { ecommerce } = this.dependencies.service.modules;
    const { service } = this.dependencies;
    const [currencies, owners] = await Promise.all([
      ecommerce.ordersToBillingModuleCurrencies.find({
        params: {
          filters: {
            and: [{ column: "orderId", method: "eq", value: next.id }],
          },
        },
      }),
      service.module.subjectsToEcommerceModuleOrders.find({
        params: {
          filters: {
            and: [
              {
                column: "ecommerceModuleOrderId",
                method: "eq",
                value: next.id,
              },
            ],
          },
        },
      }),
    ]);
    if (
      currencies.length !== 1 ||
      currencies[0].billingModuleCurrencyId !== payment.currencyId ||
      !owners.length ||
      owners.some((owner) => owner.subjectId !== subjectId)
    ) {
      return;
    }
    const input = {
      customerId: subjectId,
      payerWalletId: payment.payerWalletId,
      payerAssignmentId: payment.payerAssignmentId,
      payerStoreId: payment.payerStoreId,
      orderId: next.id,
      currencyId: payment.currencyId,
      offerId: payment.bank?.offerId,
    };
    try {
      const [quote, intent, roleScope] = await Promise.all([
        ecommerce.order.walletSettlement.preview(input),
        ecommerce.order.paymentIntent.findById({ id: payment.id }),
        walletProductRoleScope(this.dependencies.service, next.id),
      ]);
      if (
        isDeepStrictEqual(
          intent?.checkoutMetadata?.walletSubscription,
          roleScope,
        ) &&
        sameTerms(payment, quote)
      ) {
        return { ...input, subscriptionSnapshot: roleScope };
      }
    } catch (error) {
      if (
        !(error instanceof Error) ||
        !/^(?:Conflict|Validation|Not Found|Permission) error\./.test(
          error.message,
        )
      ) {
        throw error;
      }
    }
    return undefined;
  }

  async status(scope: IScope & { next?: IOrder }) {
    const paid = await this.eligiblePayment(scope);
    return {
      canCancel: Boolean(paid),
      automaticPayment: Boolean(
        paid && scope.next && (await this.previewNext(scope, scope.next, paid)),
      ),
    };
  }

  async execute(
    scope: IScope & { orderId: string },
  ): Promise<{ orderId: string; requiresConfirmation?: boolean }> {
    const { subjectId, orderId, source } = scope;
    const { repository, service, proceed } = this.dependencies;
    const orders = service.modules.ecommerce.order;
    const next = await orders.findById({ id: orderId });
    if (!next || next.type !== "cart" || next.status !== "new") {
      return { orderId };
    }
    const payment = await this.eligiblePayment(scope);
    if (!payment || !(await this.previewNext(scope, next, payment))) {
      return { orderId, requiresConfirmation: true };
    }
    if (Date.now() < new Date(source.subscriptionPeriodEndsAt!).getTime()) {
      return { orderId };
    }

    let result: {
      requiresConfirmation?: boolean;
      effect?: IPaidFulfillmentEffect;
    };
    try {
      result = await new WalletLocks({
        module: service.module,
        modules: service.modules,
        repository,
      }).withLocks(
        {
          actorId: subjectId,
          walletIds: [payment.payerWalletId],
          storeIds: payment.payerStoreId ? [payment.payerStoreId] : [],
        },
        () =>
          repository.withSubjectLock({ subjectId }, async () => {
            await service.module.subjectsToEcommerceModuleOrders.lockBuyer(
              subjectId,
              source.id,
            );
            await service.module.subjectsToEcommerceModuleOrders.lockBuyer(
              subjectId,
              orderId,
            );
            await orders.lockForLifecycle({ id: source.id });
            await orders.lockForLifecycle({ id: orderId });
            const current = await orders.findById({ id: source.id });
            const successor = await orders.findById({ id: orderId });
            if (
              !successor ||
              successor.type !== "cart" ||
              successor.status !== "new"
            ) {
              return {};
            }
            if (
              !current?.subscriptionPeriodEndsAt ||
              current.subscriptionPeriodInvoiceId !==
                source.subscriptionPeriodInvoiceId ||
              Date.now() < new Date(current.subscriptionPeriodEndsAt).getTime()
            ) {
              return { requiresConfirmation: true };
            }
            const latest = await this.eligiblePayment(
              { subjectId, source: current },
              true,
            );
            if (
              !latest ||
              latest.id !== payment.id ||
              latest.payerWalletId !== payment.payerWalletId
            ) {
              return { requiresConfirmation: true };
            }
            const input = await this.previewNext(
              { subjectId, source: current },
              successor,
              latest,
            );
            if (!input) {
              return { requiresConfirmation: true };
            }
            const settlement = orders.walletSettlement;
            const quote = await settlement.prepare(input);
            let effect: IPaidFulfillmentEffect | undefined;
            await settlement.pay(
              {
                customerId: input.customerId,
                payerWalletId: input.payerWalletId,
                currencyId: input.currencyId,
                orderId: input.orderId,
                paymentIntentId: quote.id,
                operationKey: `subscription-renewal:${orderId}`,
              },
              {
                authorize: async (accepted) => {
                  const roleScope = await walletProductRoleScope(
                    service,
                    orderId,
                  );
                  if (
                    !isDeepStrictEqual(roleScope, input.subscriptionSnapshot) ||
                    !sameTerms(latest, accepted)
                  ) {
                    throw new Error(
                      "Conflict error. Wallet subscription renewal terms changed",
                    );
                  }
                },
                onPaid: async () => {
                  effect = await proceed.fulfillPaidOrderInTransaction({
                    subjectId,
                    orderId,
                  });
                  if (!effect) {
                    throw new Error(
                      "Conflict error. The paid wallet subscription period could not be accepted",
                    );
                  }
                },
              },
            );
            return { effect };
          }),
      );
    } catch (error) {
      if (
        error instanceof Error &&
        error.message ===
          "Payment required. Insufficient available wallet balance"
      ) {
        return { orderId };
      }
      if (
        error instanceof Error &&
        error.message ===
          "Conflict error. Wallet subscription renewal terms changed"
      ) {
        return { orderId, requiresConfirmation: true };
      }
      throw error;
    }
    const { effect } = result;
    if (effect) {
      const afterPayment = async () => {
        await orders.deliverConfirmedWork(orderId);
        await proceed.dispatchPaidEffects(effect);
      };
      const commitEffects = consistencyContext.getStore()?.commitEffects;
      if (commitEffects) {
        commitEffects.push(afterPayment);
      } else {
        await afterPayment();
      }
    }
    return result.requiresConfirmation
      ? { orderId, requiresConfirmation: true }
      : { orderId };
  }
}
