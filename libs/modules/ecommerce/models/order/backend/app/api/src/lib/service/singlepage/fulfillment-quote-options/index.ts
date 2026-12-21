import type { IModel as IOrder } from "@sps/ecommerce/models/order/sdk/model";
import type { IOfferCharge } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import type { Service as OrderService } from "../index";

export interface IConstructorProps {
  findById: (props: { id: string }) => Promise<IOrder | null>;
  ordersToProducts: Pick<
    OrderService["module"]["ordersToProducts"],
    "findSelection"
  >;
  payments: Pick<
    OrderService["ordersToBillingModulePaymentIntents"],
    "findSelection"
  >;
  paymentIntent: Pick<OrderService["paymentIntent"], "findById">;
  invoice: Pick<OrderService["modules"]["billing"]["invoice"], "findById">;
  paidWalletPurchase: OrderService["walletSettlement"]["paidPurchase"];
  paymentIntentsToInvoices: Pick<
    OrderService["modules"]["billing"]["paymentIntentsToInvoices"],
    "find"
  >;
}

export interface IResult {
  fulfilledLineIds: string[];
}

export class Service {
  constructor(private readonly dependencies: IConstructorProps) {}

  async execute(props: { id: string }): Promise<IResult> {
    const {
      findById,
      ordersToProducts,
      payments,
      paymentIntent,
      invoice: invoices,
      paidWalletPurchase,
      paymentIntentsToInvoices,
    } = this.dependencies;
    const order = await findById(props);
    if (!order) {
      return { fulfilledLineIds: [] };
    }
    let sourceId = order.subscriptionSourceOrderId;
    let invoiceId = order.subscriptionSourceInvoiceId;
    if (order.type === "history") {
      sourceId = order.id;
      invoiceId = order.subscriptionPeriodInvoiceId;
    }
    if (!sourceId || !invoiceId) {
      return { fulfilledLineIds: [] };
    }
    const lines = await ordersToProducts.findSelection({
      params: {
        filters: {
          and: [{ column: "orderId", method: "eq", value: order.id }],
        },
      },
    });
    const primary = lines.filter((line) => !line.parentLineId);
    if (primary.length !== 1 || !primary[0].offerId) {
      return { fulfilledLineIds: [] };
    }
    const visited = new Set<string>();
    while (sourceId && invoiceId && !visited.has(sourceId)) {
      visited.add(sourceId);
      const source = await findById({ id: sourceId });
      if (
        !source ||
        source.type !== "history" ||
        source.subscriptionRevokedAt ||
        source.subscriptionPeriodInvoiceId !== invoiceId
      ) {
        break;
      }
      const [paymentLinks, invoiceLinks, invoice] = await Promise.all([
        payments.findSelection({
          params: {
            filters: {
              and: [{ column: "orderId", method: "eq", value: source.id }],
            },
          },
        }),
        paymentIntentsToInvoices.find({
          params: {
            filters: {
              and: [{ column: "invoiceId", method: "eq", value: invoiceId }],
            },
          },
        }),
        invoices.findById({ id: invoiceId }),
      ]);
      const intentIds = [
        ...new Set(
          invoiceLinks
            .map((link) => link.paymentIntentId)
            .filter((id) =>
              paymentLinks.some(
                (link) => link.billingModulePaymentIntentId === id,
              ),
            ),
        ),
      ];
      if (intentIds.length !== 1 || invoice?.status !== "paid") {
        break;
      }
      const intent = await paymentIntent.findById({
        id: intentIds[0],
      });
      if (intent?.type !== "one_off" || intent.status !== "succeeded") {
        break;
      }
      let acceptedCharges: Pick<
        IOfferCharge,
        "productId" | "role" | "recurrence"
      >[];
      if (invoice.provider === "wallet") {
        const purchase = await paidWalletPurchase(source.id, invoiceId);
        if (!purchase?.terms.interval || purchase.terms.id !== intent.id) {
          break;
        }
        acceptedCharges = purchase.terms.lines;
      } else {
        const snapshots = paymentLinks
          .filter(
            (link) =>
              link.billingModulePaymentIntentId === intent.id &&
              link.purchaseSnapshot,
          )
          .map((link) => link.purchaseSnapshot!);
        const main = snapshots.find(
          (snapshot) => snapshot.charge.role === "product",
        );
        if (main?.purchaseType !== "subscription") {
          break;
        }
        acceptedCharges = snapshots.map((snapshot) => snapshot.charge);
      }
      const mains = acceptedCharges.filter(
        (charge) => charge.role === "product",
      );
      if (mains.length !== 1 || mains[0].productId !== primary[0].productId) {
        break;
      }
      const delivery = acceptedCharges.filter(
        (charge) => charge.role === "delivery",
      );
      if (delivery.some((charge) => charge.recurrence === "each")) {
        break;
      }
      if (delivery.some((charge) => charge.recurrence === "first")) {
        return { fulfilledLineIds: [primary[0].id] };
      }
      sourceId = source.subscriptionSourceOrderId;
      invoiceId = source.subscriptionSourceInvoiceId;
    }
    return { fulfilledLineIds: [] };
  }
}
