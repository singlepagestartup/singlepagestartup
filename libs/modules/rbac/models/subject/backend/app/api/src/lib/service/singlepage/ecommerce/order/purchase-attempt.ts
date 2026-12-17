import { createHash } from "node:crypto";
import type {
  IEcommerceCartSelection,
  IEcommerceProductCheckoutInput,
} from "@sps/rbac/models/subject/sdk/model";
import type { SubjectServiceDependencies } from "../../index";

const canceledPurchaseVariant = "ecommerce-product-purchase-canceled";
const canceledPurchaseRetentionMs = 30 * 24 * 60 * 60 * 1000;

export interface IPurchaseIdentity {
  key: string;
  requestFingerprint: string;
}

function digest(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function destinationTerms(
  destination?: IEcommerceCartSelection["destination"],
) {
  return [
    destination?.address ?? null,
    destination?.region ?? null,
    destination?.coordinates?.latitude ?? null,
    destination?.coordinates?.longitude ?? null,
  ];
}

export function purchaseIdentity(
  subjectId: string,
  productId: string,
  data: IEcommerceProductCheckoutInput,
): IPurchaseIdentity | undefined {
  if (data.requestId === undefined) {
    return undefined;
  }
  if (
    typeof data.requestId !== "string" ||
    data.requestId.length < 1 ||
    data.requestId.length > 128
  ) {
    throw new Error("Validation error. Invalid purchase request ID");
  }
  const key = digest(["ecommerce-product-purchase", subjectId, data.requestId]);
  const services = (data.services ?? [])
    .map(({ offerId, quantity }) => JSON.stringify([offerId, quantity]))
    .sort();
  const requestFingerprint = digest([
    key,
    productId,
    data.offerId ?? null,
    data.storeId ?? null,
    data.quantity ?? 1,
    data.billingModule?.currency?.id ?? data.billingModuleCurrencyId ?? null,
    destinationTerms(data.destination),
    services,
    data.expectedQuoteVersion ?? null,
    data.provider,
    data.depositWalletId ?? null,
    data.email ?? null,
    data.account ?? null,
    data.comment ?? null,
  ]);
  return { key, requestFingerprint };
}

type Module = Pick<
  SubjectServiceDependencies["module"],
  "action" | "subjectsToEcommerceModuleOrders"
>;
type Ecommerce = SubjectServiceDependencies["modules"]["ecommerce"];

export class PurchaseAttempts {
  constructor(
    private readonly module: Module,
    private readonly ecommerce: Ecommerce,
  ) {}

  async find(subjectId: string, identity: IPurchaseIdentity) {
    const canceled = await this.module.action.find({
      params: {
        filters: {
          and: [
            { column: "variant", method: "eq", value: canceledPurchaseVariant },
            {
              column: "payload->>purchaseKey",
              method: "eq",
              value: identity.key,
            },
            {
              column: "expiresAt",
              method: "gt",
              value: new Date().toISOString(),
            },
          ],
        },
        limit: 1,
      },
    });
    if (canceled.length) {
      throw new Error("Conflict error. Purchase attempt was canceled");
    }
    const stored = await this.ecommerce.order.findPurchaseAttempt(identity.key);
    if (!stored) {
      return undefined;
    }
    const owners = await this.module.subjectsToEcommerceModuleOrders.find({
      params: {
        filters: {
          and: [
            {
              column: "ecommerceModuleOrderId",
              method: "eq",
              value: stored.orderId,
            },
          ],
        },
      },
    });
    if (
      !owners.length ||
      owners.some((owner) => owner.subjectId !== subjectId)
    ) {
      throw new Error("Permission error. Purchase attempt is unavailable");
    }
    if (stored.attempt?.requestFingerprint !== identity.requestFingerprint) {
      throw new Error("Conflict error. Purchase request terms changed");
    }
    return { orderId: stored.orderId, ...stored.attempt };
  }

  async save(props: {
    orderId: string;
    identity: IPurchaseIdentity;
    depositWalletId?: string;
  }) {
    const { fingerprint } = await this.cart(props.orderId);
    const attempt = {
      requestFingerprint: props.identity.requestFingerprint,
      cartFingerprint: fingerprint,
      depositWalletId: props.depositWalletId,
    };
    await this.ecommerce.order.attachPurchaseAttempt({
      id: props.orderId,
      key: props.identity.key,
      attempt,
    });
    return {
      cartFingerprint: attempt.cartFingerprint,
      depositWalletId: attempt.depositWalletId,
    };
  }

  async assertCart(orderId: string, expectedFingerprint: string) {
    const cart = await this.cart(orderId);
    if (cart.fingerprint !== expectedFingerprint) {
      throw new Error("Conflict error. Purchase cart changed before checkout");
    }
  }

  async cart(orderId: string) {
    const params = {
      filters: {
        and: [{ column: "orderId", method: "eq" as const, value: orderId }],
      },
    };
    const [order, lines, stores, currencies] = await Promise.all([
      this.ecommerce.order.findById({ id: orderId }),
      this.ecommerce.ordersToProducts.find({ params }),
      this.ecommerce.storesToOrders.find({ params }),
      this.ecommerce.ordersToBillingModuleCurrencies.find({ params }),
    ]);
    const fingerprint = digest([
      order?.comment ?? null,
      lines
        .map((line) =>
          JSON.stringify([
            line.id,
            line.productId,
            line.offerId,
            line.parentLineId,
            line.quantity,
            line.recurrence,
            line.quoteVersion,
            line.selectionUpdatedAt,
            line.updatedAt,
            destinationTerms(line.destination),
          ]),
        )
        .sort(),
      stores.map((store) => JSON.stringify([store.id, store.storeId])).sort(),
      currencies
        .map((currency) =>
          JSON.stringify([currency.id, currency.billingModuleCurrencyId]),
        )
        .sort(),
    ]);
    return {
      fingerprint,
      lineId: lines.find((line) => !line.parentLineId)?.id,
    };
  }

  async removeCart(subjectId: string, orderId: string) {
    const key = await this.ecommerce.order.purchaseKeyForOrder(orderId);
    if (key) {
      await this.module.action.create({
        data: {
          variant: canceledPurchaseVariant,
          expiresAt: new Date(Date.now() + canceledPurchaseRetentionMs),
          payload: {
            type: canceledPurchaseVariant,
            subjectId,
            purchaseKey: key,
          },
        },
      });
      await this.ecommerce.order.releasePurchaseAttempt({ id: orderId, key });
    }
    await this.ecommerce.order.delete({ id: orderId });
  }
}
