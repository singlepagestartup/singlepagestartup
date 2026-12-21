import { isMeteredPaymentMode } from "@sps/ecommerce/models/order/sdk/model";
import type {
  IModel as IEcommerceModuleOrder,
  IPurchaseDetails,
} from "@sps/ecommerce/models/order/sdk/model";
import type { SubjectServiceDependencies } from "../../index";
import type { IModel as IEcommerceModuleProduct } from "@sps/ecommerce/models/product/sdk/model";
import type { IPaymentAllocationSelection as IPaymentLink } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/sdk/model";
import { moneyFromMinorUnits, moneyMinorUnits } from "@sps/backend-utils";

export interface IExecuteProps {
  subjectId: string;
  orders: IEcommerceModuleOrder[];
}

interface IConstructorProps {
  service: SubjectServiceDependencies<
    | "ecommerceModuleOrderPurchasePayments"
    | "ecommerceModuleOrderCanCancelLocalRenewal"
    | "ecommerceModuleOrderWalletRenewalStatus"
    | "orderWork"
  >;
}

export class Service {
  constructor(private readonly dependencies: IConstructorProps) {}

  async execute({ subjectId, orders }: IExecuteProps) {
    const { service } = this.dependencies;
    const { retryableIds, paymentUrls } =
      await service.ecommerceModuleOrderPurchasePayments({
        subjectId,
        orders,
      });
    const saved = await this.savedPayments(
      subjectId,
      orders.map((order) => order.id),
    );
    const renewableOrderIds = orders
      .filter(
        (order) =>
          order.subscriptionPeriodInvoiceId && !order.subscriptionRevokedAt,
      )
      .map(({ id }) => id);
    const closedOfferOrders = await this.ordersWithClosedOffers(
      new Set([...retryableIds, ...renewableOrderIds]),
    );
    const productIdByOrder = new Map<string, string>();
    for (const [orderId, payment] of saved) {
      const product = payment.charges?.find(
        ({ charge }) => charge.role === "product",
      );
      if (product) {
        productIdByOrder.set(orderId, product.charge.productId);
      }
    }
    const products: Pick<IEcommerceModuleProduct, "id" | "slug">[] =
      productIdByOrder.size
        ? await service.modules.ecommerce.product.find({
            params: {
              filters: {
                and: [
                  {
                    column: "id",
                    method: "inArray",
                    value: [...new Set(productIdByOrder.values())],
                  },
                ],
              },
            },
          })
        : [];
    const slugByProduct = new Map(products.map(({ id, slug }) => [id, slug]));
    const nextBySource = new Map<string, IPurchaseDetails["nextPeriod"]>();
    const walletSubscriptions = new Map(
      orders.flatMap((order) =>
        order.subscriptionPeriodInvoiceId &&
        saved.get(order.id)?.walletInvoiceId ===
          order.subscriptionPeriodInvoiceId
          ? [[order.id, order] as const]
          : [],
      ),
    );
    const walletCancellation = new Map<string, boolean>();
    const periodOrderIds = orders
      .filter((order) => order.subscriptionPeriodInvoiceId)
      .map((order) => order.id);
    if (periodOrderIds.length) {
      const nextOrders = (await service.modules.ecommerce.order.find({
        params: {
          filters: {
            and: [
              {
                column: "subscriptionSourceOrderId",
                method: "inArray",
                value: periodOrderIds,
              },
            ],
          },
        },
      })) as IEcommerceModuleOrder[];
      if (nextOrders.length) {
        const owned = await service.module.subjectsToEcommerceModuleOrders.find(
          {
            params: {
              filters: {
                and: [
                  { column: "subjectId", method: "eq", value: subjectId },
                  {
                    column: "ecommerceModuleOrderId",
                    method: "inArray",
                    value: nextOrders.map((order) => order.id),
                  },
                ],
              },
            },
          },
        );
        const allowed = nextOrders.filter((order) =>
          owned.some(
            (owner) =>
              owner.subjectId === subjectId &&
              owner.ecommerceModuleOrderId === order.id,
          ),
        );
        const nextPayments = await service.ecommerceModuleOrderPurchasePayments(
          { subjectId, orders: allowed },
        );
        const nextSaved = await this.savedPayments(
          subjectId,
          allowed.map((order) => order.id),
        );
        for (const next of allowed) {
          if (!next.subscriptionSourceOrderId) {
            continue;
          }
          const payment = nextSaved.get(next.id);
          const totals =
            payment?.totals ??
            (
              await service.modules.ecommerce.order.findByIdTotal({
                id: next.id,
              })
            ).totals;
          const source = walletSubscriptions.get(
            next.subscriptionSourceOrderId,
          );
          const walletStatus = source
            ? await service.ecommerceModuleOrderWalletRenewalStatus({
                subjectId,
                source,
                next,
              })
            : undefined;
          if (source && walletStatus) {
            walletCancellation.set(source.id, walletStatus.canCancel);
          }
          const requiresConfirmation =
            next.type === "cart" &&
            next.status === "new" &&
            !walletStatus?.automaticPayment;
          nextBySource.set(next.subscriptionSourceOrderId, {
            orderId: next.id,
            status: next.status,
            ...((next.subscriptionPeriodStartsAt ??
            next.subscriptionScheduledStartsAt)
              ? {
                  startsAt: new Date(
                    (next.subscriptionPeriodStartsAt ??
                      next.subscriptionScheduledStartsAt)!,
                  ).toISOString(),
                }
              : {}),
            ...((next.subscriptionPeriodEndsAt ??
            next.subscriptionScheduledEndsAt)
              ? {
                  endsAt: new Date(
                    (next.subscriptionPeriodEndsAt ??
                      next.subscriptionScheduledEndsAt)!,
                  ).toISOString(),
                }
              : {}),
            paymentUrl: nextPayments.paymentUrls.get(next.id),
            totals,
            requiresConfirmation,
            ...(walletStatus?.automaticPayment
              ? { automaticWalletPayment: true }
              : {}),
          });
        }
      }
    }
    const purchases: (IEcommerceModuleOrder & {
      purchaseDetails: IPurchaseDetails;
    })[] = [];
    for (const order of orders) {
      const payment = saved.get(order.id);
      const work = await service.modules.ecommerce.order.work?.findByOrder(
        order.id,
      );
      const storeWork =
        work?.customerId === subjectId && work.taskId && work.storeId
          ? { taskId: work.taskId, storeId: work.storeId }
          : undefined;
      const productId = productIdByOrder.get(order.id);
      const totals = isMeteredPaymentMode(work?.paymentMode)
        ? { totals: [], unpriced: [] }
        : payment
          ? { totals: payment.totals, unpriced: [] }
          : await service.modules.ecommerce.order.findByIdTotal({
              id: order.id,
            });
      const protectedReceipts =
        !retryableIds.has(order.id) && !work
          ? await service.orderWork?.publishedReceipts(subjectId, order.id)
          : undefined;
      let canCancelWalletRenewal = walletCancellation.get(order.id);
      if (
        canCancelWalletRenewal === undefined &&
        walletSubscriptions.has(order.id)
      ) {
        const status = await service.ecommerceModuleOrderWalletRenewalStatus({
          subjectId,
          source: order,
        });
        canCancelWalletRenewal = status.canCancel;
      }
      const canCancelSubscriptionRenewal =
        canCancelWalletRenewal ||
        (!walletSubscriptions.has(order.id) &&
          Boolean(order.subscriptionPeriodInvoiceId) &&
          (await service.ecommerceModuleOrderCanCancelLocalRenewal(
            subjectId,
            order,
          )));
      purchases.push({
        ...order,
        purchaseDetails: {
          ...(storeWork ? { storeWork } : {}),
          primaryProductSlug: productId
            ? slugByProduct.get(productId)
            : undefined,
          canRepeatPayment:
            !isMeteredPaymentMode(work?.paymentMode) &&
            retryableIds.has(order.id) &&
            !closedOfferOrders.has(order.id),
          ...(canCancelWalletRenewal ? { canCancelWalletRenewal: true } : {}),
          ...(canCancelSubscriptionRenewal
            ? { canCancelSubscriptionRenewal: true }
            : {}),
          ...(nextBySource.has(order.id)
            ? { nextPeriod: nextBySource.get(order.id) }
            : {}),
          ...(payment?.canPayNextPeriod &&
          !nextBySource.has(order.id) &&
          !closedOfferOrders.has(order.id) &&
          order.subscriptionPeriodInvoiceId &&
          order.subscriptionPeriodEndsAt &&
          new Date(order.subscriptionPeriodEndsAt).getTime() <=
            Date.now() + 24 * 60 * 60 * 1000 &&
          !order.subscriptionRevokedAt
            ? { canPayNextPeriod: true }
            : {}),
          ...(payment?.requiresReconciliation
            ? { requiresReconciliation: true }
            : {}),
          paymentUrl: paymentUrls.get(order.id),
          totals: totals.totals,
          receipts: [],
          ...(protectedReceipts?.length ? { protectedReceipts } : {}),
          ...(payment
            ? { charges: payment.charges, invoiceShares: payment.invoiceShares }
            : {}),
          ...(totals.unpriced.length ? { unpriced: totals.unpriced } : {}),
        },
      });
    }
    return purchases;
  }

  private async ordersWithClosedOffers(orderIds: Set<string>) {
    const closedOrders = new Set<string>();
    if (!orderIds.size) return closedOrders;
    const { ecommerce } = this.dependencies.service.modules;
    const lines = await ecommerce.ordersToProducts.findSelection({
      params: {
        filters: {
          and: [{ column: "orderId", method: "inArray", value: [...orderIds] }],
        },
      },
    });
    const offerIds = [
      ...new Set(lines.flatMap(({ offerId }) => (offerId ? [offerId] : []))),
    ];
    if (!offerIds.length) return closedOrders;
    const offers = await ecommerce.storesToProducts.find({
      params: {
        filters: {
          and: [{ column: "id", method: "inArray", value: offerIds }],
        },
      },
    });
    const closed = new Set(
      offers
        .filter(({ settings }) => settings?.closedForNewOrders)
        .map(({ id }) => id),
    );
    for (const { orderId, offerId } of lines) {
      if (offerId && closed.has(offerId)) closedOrders.add(orderId);
    }
    return closedOrders;
  }

  private async savedPayments(subjectId: string, orderIds: string[]) {
    const { service } = this.dependencies;
    const result = new Map<
      string,
      Pick<
        IPurchaseDetails,
        | "charges"
        | "invoiceShares"
        | "totals"
        | "canPayNextPeriod"
        | "requiresReconciliation"
      > & { walletInvoiceId?: string }
    >();
    if (!orderIds.length) {
      return result;
    }
    const links: IPaymentLink[] =
      await service.modules.ecommerce.order.ordersToBillingModulePaymentIntents.findSelection(
        {
          params: {
            filters: {
              and: [{ column: "orderId", method: "inArray", value: orderIds }],
            },
          },
        },
      );
    const intentIds = [
      ...new Set(links.map((link) => link.billingModulePaymentIntentId)),
    ];
    if (!intentIds.length) {
      return result;
    }
    const [intents, invoiceLinks, currencyLinks, allOrderLinks] =
      await Promise.all([
        service.modules.ecommerce.order.paymentIntent.find({
          params: {
            filters: {
              and: [{ column: "id", method: "inArray", value: intentIds }],
            },
          },
        }),
        service.modules.billing.paymentIntentsToInvoices.find({
          params: {
            filters: {
              and: [
                {
                  column: "paymentIntentId",
                  method: "inArray",
                  value: intentIds,
                },
              ],
            },
          },
        }),
        service.modules.billing.paymentIntentsToCurrencies.find({
          params: {
            filters: {
              and: [
                {
                  column: "paymentIntentId",
                  method: "inArray",
                  value: intentIds,
                },
              ],
            },
          },
        }),
        service.modules.ecommerce.order.ordersToBillingModulePaymentIntents.findSelection(
          {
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
          },
        ),
      ]);
    if (!invoiceLinks.length) {
      return result;
    }
    const [invoices, currencies] = await Promise.all([
      service.modules.billing.invoice.find({
        params: {
          filters: {
            and: [
              {
                column: "id",
                method: "inArray",
                value: [...new Set(invoiceLinks.map((link) => link.invoiceId))],
              },
            ],
          },
        },
      }),
      service.modules.billing.currency.find({
        params: {
          filters: {
            and: [
              {
                column: "id",
                method: "inArray",
                value: [
                  ...new Set(currencyLinks.map((link) => link.currencyId)),
                ],
              },
            ],
          },
        },
      }),
    ]);
    const fullInvoiceLinks =
      await service.modules.billing.paymentIntentsToInvoices.find({
        params: {
          filters: {
            and: [
              {
                column: "invoiceId",
                method: "inArray",
                value: invoices.map((invoice) => invoice.id),
              },
            ],
          },
        },
      });
    const fullIntentIds = [
      ...new Set(fullInvoiceLinks.map((link) => link.paymentIntentId)),
    ];
    const fullOrderLinks: IPaymentLink[] = fullIntentIds.length
      ? await service.modules.ecommerce.order.ordersToBillingModulePaymentIntents.findSelection(
          {
            params: {
              filters: {
                and: [
                  {
                    column: "billingModulePaymentIntentId",
                    method: "inArray",
                    value: fullIntentIds,
                  },
                ],
              },
            },
          },
        )
      : allOrderLinks;
    const linkedOrderIds = [
      ...new Set(fullOrderLinks.map((link) => link.orderId)),
    ];
    const ownership = linkedOrderIds.length
      ? await service.module.subjectsToEcommerceModuleOrders.find({
          params: {
            filters: {
              and: [
                {
                  column: "ecommerceModuleOrderId",
                  method: "inArray",
                  value: linkedOrderIds,
                },
              ],
            },
          },
        })
      : [];
    const ownedOrders = new Set(
      ownership
        .filter((link) => link.subjectId === subjectId)
        .map((link) => link.ecommerceModuleOrderId),
    );
    for (const link of ownership) {
      if (link.subjectId !== subjectId) {
        ownedOrders.delete(link.ecommerceModuleOrderId);
      }
    }
    const intentsWithOrders = new Set(
      fullOrderLinks.map((link) => link.billingModulePaymentIntentId),
    );
    for (const orderId of orderIds) {
      const orderLinks = links.filter((link) => link.orderId === orderId);
      const candidates = intents.filter(
        (intent) =>
          (intent.checkoutProvider !== "wallet" ||
            intent.status === "succeeded") &&
          orderLinks.some(
            (link) => link.billingModulePaymentIntentId === intent.id,
          ),
      );
      candidates.sort((left, right) => {
        const paid =
          Number(right.status === "succeeded") -
          Number(left.status === "succeeded");
        return (
          paid ||
          new Date(right.createdAt).getTime() -
            new Date(left.createdAt).getTime() ||
          right.id.localeCompare(left.id)
        );
      });
      const intent = candidates[0];
      if (!intent) {
        continue;
      }
      const charges = orderLinks.flatMap((link) => {
        if (
          link.billingModulePaymentIntentId !== intent.id ||
          !link.purchaseSnapshot
        ) {
          return [];
        }
        return [
          {
            ...link.purchaseSnapshot,
            orderLineId: link.orderLineId ?? undefined,
          },
        ];
      });
      const currencyId =
        charges[0]?.currencyId ??
        currencyLinks.find((link) => link.paymentIntentId === intent.id)
          ?.currencyId;
      const currency = currencies.find((entry) => entry.id === currencyId);
      if (!currency) {
        continue;
      }
      const invoiceIds = invoiceLinks
        .filter((link) => link.paymentIntentId === intent.id)
        .map((link) => link.invoiceId);
      const selectedInvoices = invoices.filter((invoice) =>
        invoiceIds.includes(invoice.id),
      );
      selectedInvoices.sort(
        (left, right) =>
          Number(right.status === "paid") - Number(left.status === "paid") ||
          new Date(right.createdAt).getTime() -
            new Date(left.createdAt).getTime() ||
          right.id.localeCompare(left.id),
      );
      const invoice = selectedInvoices[0];
      if (!invoice) {
        continue;
      }
      const sharedIntentIds = new Set<string>(
        fullInvoiceLinks
          .filter((link) => link.invoiceId === invoice.id)
          .map((link) => link.paymentIntentId),
      );
      const sharedOrderIds = [
        ...new Set(
          fullOrderLinks
            .filter((link) =>
              sharedIntentIds.has(link.billingModulePaymentIntentId),
            )
            .map((link) => link.orderId),
        ),
      ].sort();
      const amount = charges.length
        ? moneyFromMinorUnits(
            charges.reduce(
              (sum, charge) => sum + moneyMinorUnits(charge.amount),
              0n,
            ),
          )
        : null;
      const ownsWholeInvoice =
        sharedOrderIds.includes(orderId) &&
        [...sharedIntentIds].every((id) => intentsWithOrders.has(id)) &&
        sharedOrderIds.every((id) => ownedOrders.has(id));
      const showSharedTotal =
        ownsWholeInvoice && amount === null && sharedOrderIds[0] === orderId;
      result.set(orderId, {
        ...(invoice.provider === "wallet" &&
        invoice.status === "paid" &&
        intent.status === "succeeded"
          ? { walletInvoiceId: invoice.id }
          : {}),
        canPayNextPeriod:
          intent.type === "one_off" &&
          intent.status === "succeeded" &&
          charges.some((charge) => charge.purchaseType === "subscription"),
        requiresReconciliation: intent.status === "requires_reconciliation",
        charges,
        totals:
          amount !== null
            ? [{ total: amount, billingModuleCurrency: currency }]
            : showSharedTotal
              ? [{ total: invoice.amount, billingModuleCurrency: currency }]
              : [],
        invoiceShares: ownsWholeInvoice
          ? [
              {
                invoiceId: invoice.id,
                invoiceAmount: invoice.amount,
                amount,
                currencyId: currency.id,
                orderIds: sharedOrderIds,
                showSharedTotal,
                status: invoice.status,
              },
            ]
          : [],
      });
    }
    return result;
  }
}
