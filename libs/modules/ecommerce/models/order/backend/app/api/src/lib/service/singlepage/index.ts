import { and, asc, eq, exists, isNotNull, or, sql } from "drizzle-orm";
import { WalletSettlement } from "../startup/wallet-settlement";
import { createModule } from "../module";
import { createModules } from "@sps/ecommerce/backend/app/api/src/lib/modules";
import { Service as FulfillmentQuoteOptionsService } from "../startup/fulfillment-quote-options";
import { Service as CartDetailsService } from "../startup/find-by-id/cart-details";
import "reflect-metadata";
import { inject, injectable } from "inversify";
import { CRUDService, DI } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/models/order/backend/repository/database";
import { Repository } from "../../repository";
import { Service as ClearOldOrdersService } from "../startup/clear-old-orders";
import type { IExecuteProps as IClearOldOrdersExecuteProps } from "./clear-old-orders";
import type {
  Service as FindByIdCheckoutAttributesService,
  IExecuteProps as IFindByIdCheckoutAttributesExecuteProps,
} from "./find-by-id/checkout-attributes";
import type {
  Service as FindByIdTotalService,
  IExecuteProps as IFindByIdTotalExecuteProps,
} from "./find-by-id/total";
import type {
  Service as FindByIdQuantityService,
  IExecuteProps as IFindByIdQuantityExecuteProps,
} from "./find-by-id/quantity";
import { Service as GetExtendedService } from "../startup/find-by-id/extended";
import type {
  IExecuteProps as IGetExtendedExecuteProps,
  IResult as IGetExtendedResult,
} from "./find-by-id/extended";
import { OrderDI } from "../../di";
import { Service as OrdersToBillingModulePaymentIntentsService } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/app/api/src/lib/service";
import { Service as BillingPaymentIntentService } from "@sps/billing/models/payment-intent/backend/app/api/src/lib/service";
import { Service as SubscriptionPeriodService } from "../startup/subscription-period";
import { Service as LifecycleService } from "../startup/lifecycle";
import { Service as OrderWork } from "../startup/work";
import { OrderReceipts } from "../startup/receipts";
import { OrderPaymentEffects } from "../startup/payment-effects";
import { logger, parseExactMonetaryAmount } from "@sps/backend-utils";
import type {
  IExecuteProps as ISubscriptionPeriodProps,
  IFreezeProps as ISubscriptionPeriodFreezeProps,
} from "./subscription-period";

export type IExtendedEcommerceModuleOrder = IGetExtendedResult;

type Order = typeof Table.$inferSelect;
type TStatusDelivery = (order: Order, previousStatus: string) => Promise<void>;

type TDeliverOrderWork = (event: {
  orderId: string;
  eventId: string;
}) => Promise<unknown>;

@injectable()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  withLifecycleLock<T>(
    id: string,
    operation: () => Promise<T>,
    mode: "update" | "no key update" = "update",
  ) {
    return this.repository.withLifecycleLock(id, operation, mode);
  }
  patchFulfillment(...args: Parameters<Repository["patchFulfillment"]>) {
    return this.repository.patchFulfillment(...args);
  }

  protected override async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (record.bankQuote) {
      throw new Error("Conflict error. No editable Order matches this request");
    }
    if (await this.deletionBlocked?.(record.id)) {
      throw new Error("Conflict error. Order has a recorded purchase attempt");
    }
    if (await this.hasFinancialHistory(record.id)) {
      throw new Error("Conflict error. Order belongs to the payment history");
    }
  }

  // Archived payments still reference the order. The retention job must
  // preserve even unpaid attempts when it removes a canceled order for good.
  protected async hasFinancialHistory(orderId: string, includeUnpaid = false) {
    return (
      (await this.module.ordersToBillingModuleTransactions.hasOrderTransactions(
        orderId,
      )) ||
      (await this.ordersToBillingModulePaymentIntents.hasOrderPayments(
        orderId,
        includeUnpaid,
      ))
    );
  }

  private deletionBlocked?: (orderId: string) => Promise<boolean>;
  private deliverOrderWork?: TDeliverOrderWork;
  private deliverStatus?: TStatusDelivery;

  configureDeletionGuard(blocked: (orderId: string) => Promise<boolean>) {
    this.deletionBlocked = blocked;
  }

  configureStatusDelivery(deliver: TStatusDelivery) {
    this.deliverStatus = deliver;
  }

  private async withStatusDelivery<T extends Order | undefined | null>(
    id: string,
    write: () => Promise<T>,
    schedulePaidReceipt = false,
  ): Promise<T> {
    const deliver = this.deliverStatus;
    if (!deliver && !schedulePaidReceipt) {
      return write();
    }
    return this.repository.withLifecycleLock(
      id,
      async () => {
        const before = await this.findById({ id });
        const after = await write();
        if (before && after && before.status !== after.status) {
          if (deliver) {
            await deliver(after, before.status);
          }
          if (
            schedulePaidReceipt &&
            after.status === "paid" &&
            ["paying", "canceling", "canceled"].includes(before.status)
          ) {
            await this.paymentEffects.enqueueReceipt(id);
          }
        }
        return after;
      },
      "no key update",
    );
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }

  async missingPayments(limit: number) {
    const orders = this.readProjection("unpaid_orders");
    const invoices =
      this.modules.billing.invoice.readProjection("paid_invoices");
    const Invoice = invoices.records;
    const Table = orders.records;
    await orders.track();
    await invoices.track({
      and: [{ column: "status", method: "eq", value: "paid" }],
    });
    const paidServiceInvoice = this.readQueries
      .select({ id: Invoice.id })
      .from(Invoice)
      .where(
        and(
          eq(
            Invoice.id,
            sql`(${Table.fulfillmentWork}->'resultInvoice'->>'id')::uuid`,
          ),
          eq(Invoice.variant, "service-result"),
          eq(Invoice.status, "paid"),
        ),
      );
    return this.readQueries
      .select({ orderId: Table.id })
      .from(Table)
      .where(
        and(
          or(
            eq(Table.status, "paid"),
            and(
              eq(Table.status, "canceled"),
              sql`${Table.fulfillmentWork}->>'state' = 'canceled'`,
              exists(paidServiceInvoice),
            ),
          ),
          isNotNull(Table.fulfillmentWork),
          sql`${Table.fulfillmentWork}->>'paid' is null`,
        ),
      )
      .orderBy(asc(Table.updatedAt), asc(Table.id))
      .limit(limit);
  }

  workOriginProjection(alias: string) {
    return this.repository.workOriginProjection(alias);
  }

  purchaseHistoryProjection(alias: string) {
    return this.selectProjection(alias, undefined, true);
  }

  async lockBankQuote(id: string, senderWalletId: string) {
    const terms = await this.repository.lockBankQuote(id, senderWalletId);
    if (!terms) return undefined;
    const confirmation =
      await this.module.ordersToBillingModuleTransactions.bankConfirmation(id);
    if (confirmation?.deletedAt)
      throw new Error("Conflict error. The bank quote was already confirmed");
    return { terms, receiptId: confirmation?.receiptId ?? null };
  }

  async acceptBankQuote(id: string, receiptId: string, duplicate = false) {
    await this.module.ordersToBillingModuleTransactions.confirmBankQuote(
      id,
      receiptId,
    );
    await this.repository.markBankQuoteAccepted(id, duplicate);
  }

  async promoteBankExchange(id: string) {
    return this.withStatusDelivery(id, async () => {
      const history =
        this.module.ordersToBillingModuleTransactions.ledgerProjection(
          "past_confirmations",
        );
      await history.track({
        and: [{ column: "orderId", method: "eq", value: id }],
      });
      const confirmations = this.readQueries
        .select({ id: history.records.id })
        .from(history.records)
        .where(
          and(
            eq(history.records.orderId, id),
            eq(history.records.variant, "bank-quote-confirmation"),
          ),
        );
      await this.repository.promoteBankExchange(
        id,
        sql`not exists (${confirmations})`,
      );
      return this.findById({ id });
    });
  }

  get walletSettlement() {
    return new WalletSettlement(this);
  }

  get receipts() {
    return new OrderReceipts(this);
  }

  get paymentEffects() {
    return new OrderPaymentEffects(this);
  }

  get work() {
    return new OrderWork(this);
  }

  configurePaymentDelivery(deliver: TDeliverOrderWork) {
    this.deliverOrderWork = deliver;
  }

  async deliverConfirmedWork(orderId: string) {
    if (!this.deliverOrderWork) {
      return;
    }
    try {
      const work = await this.work.findByOrder(orderId);
      if (work?.paid && !work.receiptFileId) {
        await this.deliverOrderWork({ orderId, eventId: work.paid.id });
      }
    } catch {
      logger.warn({ event: "ecommerce.order-work.delivery-deferred", orderId });
    }
  }

  declare repository: Repository;
  constructor(
    @inject(DI.IRepository) repository: Repository,
    @inject(OrderDI.IFindByIdCheckoutAttributesService)
    readonly findByIdCheckoutAttributesService: FindByIdCheckoutAttributesService,
    @inject(OrderDI.IFindByIdTotalService)
    readonly findByIdTotalService: FindByIdTotalService,
    @inject(OrderDI.IFindByIdQuantityService)
    readonly findByIdQuantityService: FindByIdQuantityService,
    @inject(OrderDI.IOrdersToBillingModulePaymentIntentsService)
    readonly ordersToBillingModulePaymentIntents: OrdersToBillingModulePaymentIntentsService,
    @inject(OrderDI.IPaymentIntentService)
    readonly paymentIntent: BillingPaymentIntentService,
  ) {
    super(repository);
  }

  protected override async insert(data: Record<string, unknown>) {
    return super.insert(this.lifecycleService().writableData(data));
  }

  override async update(props: {
    id: string;
    data: Partial<(typeof Table)["$inferSelect"]>;
  }) {
    const write = async () => {
      const lifecycle = this.lifecycleService();
      let order: typeof Table.$inferSelect | null = null;
      if (
        lifecycle.protectedLifecycleFields.some((field) => field in props.data)
      ) {
        order = await this.findById({ id: props.id });
      }
      const data = lifecycle.writableData(props.data, order);
      return super.update({ id: props.id, data });
    };
    if (typeof props.data.status === "string") {
      return this.withStatusDelivery(
        props.id,
        write,
        props.data.status === "paid",
      );
    }
    return write();
  }

  private lifecycleService() {
    return new LifecycleService(this.repository);
  }

  async findByIdCartDetails(props: { id: string }) {
    return new CartDetailsService({
      ordersToProducts: this.module.ordersToProducts,
      product: this.module.product,
      total: (input) => this.findByIdTotal(input),
      ordersToCurrencies: this.module.ordersToBillingModuleCurrencies,
    }).execute(props);
  }

  async acceptSubscriptionPeriod(props: ISubscriptionPeriodProps) {
    return this.subscriptionPeriodService().execute(props);
  }

  createNextPeriodCart(props: {
    sourceOrderId: string;
    sourceInvoiceId: string;
    interval: string;
  }) {
    return this.lifecycleService().createNextPeriodCart(props);
  }

  configureNextPeriod(
    props: Parameters<LifecycleService["configureNextPeriod"]>[0],
  ) {
    return this.lifecycleService().configureNextPeriod(props);
  }

  async assertSubscriptionPayment(props: { id: string }) {
    return this.subscriptionPeriodService().assertPayment(props);
  }

  /** A shared recurring contract must survive when another Product still needs it. */
  async hasSharedSubscriptionRenewal(props: { id: string }) {
    const order = await this.findByIdExtended(props);
    const intentIds: string[] = [];
    for (const {
      billingModulePaymentIntent: intent,
    } of order.ordersToBillingModulePaymentIntents) {
      if (intent.type !== "subscription" || intent.amount === 0) {
        continue;
      }
      if (
        await this.paymentIntent.hasProviderManagedSubscriptionRenewal({
          id: intent.id,
        })
      ) {
        intentIds.push(intent.id);
      }
    }
    if (!intentIds.length) {
      return false;
    }
    const links = await this.ordersToBillingModulePaymentIntents.findSelection({
      params: {
        filters: {
          and: [
            {
              column: "billingModulePaymentIntentId",
              method: "inArray",
              value: intentIds,
            },
          ],
        },
      },
    });
    return links.some(
      (link) =>
        intentIds.includes(link.billingModulePaymentIntentId) &&
        link.orderId !== props.id,
    );
  }

  async stopSubscriptionRenewal(props: { id: string }) {
    const order = await this.findByIdExtended(props);
    if (await this.hasSharedSubscriptionRenewal(props)) {
      throw new Error(
        "Conflict error. Shared recurring payment requires reconciliation before cancellation",
      );
    }
    for (const {
      billingModulePaymentIntent: intent,
    } of order.ordersToBillingModulePaymentIntents) {
      await this.paymentIntent.stopSubscriptionRenewal({
        id: intent.id,
      });
    }
  }

  async revokeSubscription(props: { id: string }) {
    const order = await this.findByIdExtended(props);
    if (
      order.type !== "history" ||
      order.checkoutAttributesByCurrency.type !== "subscription"
    ) {
      return undefined;
    }
    return this.lifecycleService().revokeSubscription(props);
  }

  async lockForLifecycle(props: { id: string }) {
    return this.repository.lockForLifecycle(props);
  }

  async transitionPaymentStatus(props: {
    id: string;
    expectedStatus: string;
    expectedUpdatedAt: string | Date;
    status: "canceling" | "canceled";
  }) {
    const order = await this.findById({ id: props.id });
    if (
      !order ||
      order.status !== props.expectedStatus ||
      new Date(order.updatedAt).getTime() !==
        new Date(props.expectedUpdatedAt).getTime()
    ) {
      return undefined;
    }
    const recoverable =
      order.type === "history" &&
      Boolean(order.paymentFailureCanceledAt) &&
      !order.subscriptionPeriodInvoiceId &&
      !order.subscriptionPeriodStartsAt &&
      !order.subscriptionPeriodEndsAt &&
      !order.subscriptionRevokedAt;
    const allowed =
      (props.status === "canceling" && order.status === "paying") ||
      (props.status === "canceled" &&
        order.status === "canceling" &&
        recoverable);
    if (!allowed) {
      return undefined;
    }
    return this.withStatusDelivery(props.id, () =>
      this.lifecycleService().writePaymentStatus({
        before: order,
        status: props.status,
      }),
    );
  }

  async completePaymentStatus(props: {
    id: string;
    expectedStatus: string;
    expectedUpdatedAt: string | Date;
    onPaymentSucceeded: (
      order: (typeof Table)["$inferSelect"],
    ) => Promise<void>;
  }) {
    return this.repository.withLifecycleLock(
      props.id,
      async () => {
        const order = await this.findById({ id: props.id });
        if (
          !order ||
          order.subscriptionRevokedAt ||
          order.status !== props.expectedStatus ||
          new Date(order.updatedAt).getTime() !==
            new Date(props.expectedUpdatedAt).getTime() ||
          (order.status !== "paying" &&
            (!order.paymentFailureCanceledAt ||
              !["canceling", "canceled"].includes(order.status) ||
              order.type !== "history" ||
              order.subscriptionPeriodInvoiceId ||
              order.subscriptionPeriodStartsAt ||
              order.subscriptionPeriodEndsAt ||
              order.subscriptionRevokedAt))
        ) {
          return undefined;
        }
        if (
          order.status !== "paying" &&
          (await this.repository.fulfillmentForOrder(order.id))?.state ===
            "canceled"
        ) {
          return undefined;
        }
        // The row lock gives one check ownership before project effects run.
        // Hook failure rolls back and leaves the original payment state retryable.
        await props.onPaymentSucceeded(order);
        const afterHook = await this.findById({ id: props.id });
        if (
          !afterHook ||
          afterHook.status !== order.status ||
          afterHook.subscriptionRevokedAt ||
          new Date(afterHook.paymentFailureCanceledAt ?? 0).getTime() !==
            new Date(order.paymentFailureCanceledAt ?? 0).getTime()
        ) {
          return undefined;
        }
        const paid = await this.withStatusDelivery(props.id, () =>
          this.lifecycleService().writePaymentStatus({
            before: afterHook,
            status: "paid",
          }),
        );
        if (paid) {
          await this.work.confirmPayment(paid.id);
          await this.paymentEffects.enqueueReceipt(paid.id);
        }
        return paid;
      },
      "no key update",
    );
  }

  async cancelUnfulfilledWork(id: string, taskId: string) {
    return this.repository.withLifecycleLock(id, async () => {
      const order = await this.findById({ id });
      if (
        !order ||
        order.subscriptionPeriodStartsAt ||
        ![
          "new",
          "paying",
          "paid",
          "approving",
          "packaging",
          "delivering",
          "canceling",
          "requested_cancelation",
        ].includes(order.status)
      ) {
        return;
      }
      const work = await this.repository.fulfillmentForOrder(id);
      if (
        work &&
        (work.taskId !== taskId ||
          work.state === "in-transit" ||
          work.state === "delivered")
      ) {
        return;
      }
      if (order.status === "delivering" && work?.kind !== "individual-service")
        return;
      if (work) {
        await this.repository.patchFulfillment(id, { state: "canceled" });
      }
      return this.update({ id, data: { status: "canceled", type: "history" } });
    });
  }

  async deleteCanceledWithoutPayment(props: {
    id: string;
    createdBefore: Date;
  }) {
    return this.repository.withLifecycleLock(props.id, async () => {
      const order = await this.findById({ id: props.id });
      if (
        !order ||
        order.status !== "canceled" ||
        order.paymentFailureCanceledAt ||
        new Date(order.createdAt) >= props.createdBefore ||
        (await this.deletionBlocked?.(props.id))
      ) {
        return undefined;
      }
      if (
        order.type === "history" &&
        (await this.repository.fulfillmentForOrder(order.id))?.kind ===
          "individual-service"
      ) {
        return undefined;
      }
      if (
        !(await this.repository.isEditable(order.id)) ||
        (await this.hasFinancialHistory(order.id, true))
      ) {
        return undefined;
      }
      await this.purgeForMaintenance(order.id);
      return order;
    });
  }

  async expireSubscriptionPeriod(props: {
    id: string;
    expectedInvoiceId: string;
    expectedEndsAt: string;
  }) {
    const order = await this.findById({ id: props.id });
    const now = new Date();
    if (
      !order ||
      !["delivering", "requested_cancelation"].includes(order.status) ||
      order.subscriptionPeriodInvoiceId !== props.expectedInvoiceId ||
      !order.subscriptionPeriodEndsAt ||
      new Date(order.subscriptionPeriodEndsAt).getTime() !==
        new Date(props.expectedEndsAt).getTime() ||
      new Date(order.subscriptionPeriodEndsAt) > now
    ) {
      return undefined;
    }
    return this.withStatusDelivery(props.id, () =>
      this.lifecycleService().expireSubscriptionPeriod({
        before: order,
        now,
      }),
    );
  }

  async freezeSubscriptionPeriod(props: ISubscriptionPeriodFreezeProps) {
    return this.subscriptionPeriodService().freeze(props);
  }

  private subscriptionPeriodService() {
    return new SubscriptionPeriodService({
      paymentIntent: this.paymentIntent,
      findByIdExtended: (props) => this.findByIdExtended(props),
      findById: (props) => this.findById(props),
      writeSubscriptionPeriod: (props) =>
        this.withStatusDelivery(props.id, () =>
          this.lifecycleService().writeSubscriptionPeriod(props),
        ),
    });
  }

  async findByIdExtended(
    props: IGetExtendedExecuteProps,
  ): Promise<IGetExtendedResult> {
    return new GetExtendedService({
      walletPayment: (orderId) => this.walletSettlement.savedPayment(orderId),
      findById: ({ id }) => this.findById({ id }),
      findByIdCheckoutAttributes: this.findByIdCheckoutAttributesService,
      findByIdPopulateProduct: ({ id }) =>
        this.module.product.findByIdPopulate({ id }),
      ordersToProducts: this.module.ordersToProducts,
      ordersToBillingModuleCurrencies:
        this.module.ordersToBillingModuleCurrencies,
      ordersToFileStorageModuleFiles:
        this.module.ordersToFileStorageModuleFiles,
      ordersToBillingModulePaymentIntents:
        this.ordersToBillingModulePaymentIntents,
      currency: this.modules.billing.currency,
      paymentIntent: this.paymentIntent,
      paymentIntentsToCurrencies:
        this.modules.billing.paymentIntentsToCurrencies,
      paymentIntentsToInvoices: this.modules.billing.paymentIntentsToInvoices,
      invoice: this.modules.billing.invoice,
      file: this.modules.fileStorage.file,
    }).execute(props);
  }

  async clearOldOrders(props: IClearOldOrdersExecuteProps) {
    return new ClearOldOrdersService({
      find: (findProps) => this.find(findProps),
      deleteCanceledWithoutPayment: (input) =>
        this.deleteCanceledWithoutPayment(input),
    }).execute(props);
  }

  async findByIdCheckoutAttributes(
    props: IFindByIdCheckoutAttributesExecuteProps,
  ) {
    const saved = await this.savedCheckoutContext(props.id);
    if (saved) {
      return saved.checkoutAttributesByCurrency;
    }
    return this.findByIdCheckoutAttributesService.execute(props);
  }

  async findByIdCheckoutAttributesByCurrency(
    props: IFindByIdCheckoutAttributesExecuteProps,
  ) {
    const saved = await this.savedCheckoutContext(props.id);
    if (saved) {
      return saved.checkoutAttributesByCurrency;
    }
    return this.findByIdCheckoutAttributesService.execute(props);
  }

  private async savedCheckoutContext(id: string) {
    const order = await this.findById({ id });
    if (order?.type !== "history") {
      return;
    }
    const payments =
      await this.ordersToBillingModulePaymentIntents.findSelection({
        params: {
          filters: { and: [{ column: "orderId", method: "eq", value: id }] },
        },
      });
    if (
      !payments.some((payment) => payment.purchaseSnapshot) &&
      !(await this.walletSettlement.savedPayment(id))
    ) {
      return;
    }
    const extended = await this.findByIdExtended({ id });
    return extended;
  }

  async fulfillmentQuoteOptions(props: { id: string }) {
    return new FulfillmentQuoteOptionsService({
      findById: (input) => this.findById(input),
      ordersToProducts: this.module.ordersToProducts,
      payments: this.ordersToBillingModulePaymentIntents,
      paymentIntent: this.paymentIntent,
      paymentIntentsToInvoices: this.modules.billing.paymentIntentsToInvoices,
      invoice: this.modules.billing.invoice,
      paidWalletPurchase: (orderId, invoiceId) =>
        this.walletSettlement.paidPurchase(orderId, invoiceId),
    }).execute(props);
  }

  async findByIdTotal(props: IFindByIdTotalExecuteProps) {
    const resultPrice = await this.work.resultPriceForOrder(props.id);
    if (resultPrice) {
      const currency = await this.modules.billing.currency.findById({
        id: resultPrice.currencyId,
      });
      if (!currency) {
        throw new Error("Not Found error. Result currency is unavailable");
      }
      return {
        totals: [
          {
            total: parseExactMonetaryAmount(resultPrice.price),
            billingModuleCurrency: currency,
          },
        ],
        availableCurrencyIds: [currency.id],
        unpriced: [],
        fixedCurrencyId: currency.id,
      };
    }
    const saved = await this.savedCheckoutContext(props.id);
    if (saved) {
      const currency =
        saved.ordersToBillingModuleCurrencies[0]?.billingModuleCurrency;
      if (!currency) {
        throw new Error(
          "Validation error. Saved purchase currency is unavailable",
        );
      }
      return {
        totals: [
          {
            total: saved.checkoutAttributesByCurrency.amount,
            billingModuleCurrency: currency,
          },
        ],
        availableCurrencyIds: [currency.id],
        unpriced: [],
      };
    }
    const options = await this.fulfillmentQuoteOptions(props);
    return this.findByIdTotalService.execute(props, options);
  }

  async findByIdQuantity(props: IFindByIdQuantityExecuteProps) {
    return this.findByIdQuantityService.execute(props);
  }
}
