import { createHash } from "node:crypto";
import { v5 } from "uuid";
import type {
  IEcommerceCartSelection,
  IEcommerceProductCheckoutInput,
} from "@sps/rbac/models/subject/sdk/model";
import type { SubjectServiceDependencies } from "../../index";

const canceledPurchaseVariant = "ecommerce-product-purchase-canceled";
export const purchaseOperationType = "ecommerce-product-purchase";
export const purchaseRetentionMs = 30 * 24 * 60 * 60 * 1000;

export interface IPurchaseIdentity {
  key: string;
  requestFingerprint: string;
}

export interface IPendingPurchaseOperationPayload {
  type: typeof purchaseOperationType;
  ecommerceModuleOrderId: string;
  requestFingerprint: string;
  cartFingerprint: string;
  depositWalletId?: string;
}

interface ICanceledPurchaseOperationPayload {
  type: typeof purchaseOperationType;
  canceled: true;
}

export type IPurchaseOperationPayload =
  IPendingPurchaseOperationPayload | ICanceledPurchaseOperationPayload;

export function purchaseActionId(key: string): string {
  return v5(`${purchaseOperationType}:${key}`, v5.URL);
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
  const key = digest([purchaseOperationType, subjectId, data.requestId]);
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
  "action" | "subjectsToActions" | "subjectsToEcommerceModuleOrders"
>;
type Ecommerce = SubjectServiceDependencies["modules"]["ecommerce"];

export interface IPurchaseReplay {
  orderId: string;
  cartFingerprint: string;
  depositWalletId?: string;
}

export class PurchaseAttempts {
  constructor(
    private readonly module: Module,
    private readonly ecommerce: Ecommerce,
  ) {}

  async find(
    subjectId: string,
    identity: IPurchaseIdentity,
  ): Promise<IPurchaseReplay | undefined> {
    const stored =
      await this.module.action.findOperation<IPurchaseOperationPayload>({
        id: purchaseActionId(identity.key),
        type: purchaseOperationType,
      });
    if (!stored) {
      await this.assertNoLegacyCancellation(identity.key);
      return undefined;
    }
    if ("canceled" in stored.payload) {
      throw new Error("Conflict error. Purchase attempt was canceled");
    }
    const {
      ecommerceModuleOrderId: orderId,
      requestFingerprint,
      cartFingerprint,
      depositWalletId,
    } = stored.payload;
    if (!orderId || !cartFingerprint) {
      throw new Error("Conflict error. Purchase attempt is unavailable");
    }
    const [requestOwners, orderOwners] = await Promise.all([
      this.module.subjectsToActions.find({
        params: {
          filters: {
            and: [{ column: "actionId", method: "eq", value: stored.id }],
          },
        },
      }),
      this.module.subjectsToEcommerceModuleOrders.find({
        params: {
          filters: {
            and: [
              {
                column: "ecommerceModuleOrderId",
                method: "eq",
                value: orderId,
              },
            ],
          },
        },
      }),
    ]);
    if (
      !requestOwners.length ||
      requestOwners.some((owner) => owner.subjectId !== subjectId) ||
      !orderOwners.length ||
      orderOwners.some((owner) => owner.subjectId !== subjectId)
    ) {
      throw new Error("Permission error. Purchase attempt is unavailable");
    }
    if (requestFingerprint !== identity.requestFingerprint) {
      throw new Error("Conflict error. Purchase request terms changed");
    }
    return { orderId, cartFingerprint, depositWalletId };
  }

  private async assertNoLegacyCancellation(key: string) {
    const canceled = await this.module.action.find({
      params: {
        filters: {
          and: [
            { column: "variant", method: "eq", value: canceledPurchaseVariant },
            {
              column: "payload->>purchaseKey",
              method: "eq",
              value: key,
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
  }

  async save(props: {
    subjectId: string;
    orderId: string;
    identity: IPurchaseIdentity;
    depositWalletId?: string;
  }): Promise<Omit<IPurchaseReplay, "orderId">> {
    const { fingerprint } = await this.cart(props.orderId);
    await this.record({
      subjectId: props.subjectId,
      key: props.identity.key,
      ecommerceModuleOrderId: props.orderId,
      requestFingerprint: props.identity.requestFingerprint,
      cartFingerprint: fingerprint,
      depositWalletId: props.depositWalletId,
    });
    return {
      cartFingerprint: fingerprint,
      depositWalletId: props.depositWalletId,
    };
  }

  // The upgrade also records an already accepted cart without repricing it.
  async record({
    subjectId,
    key,
    ...terms
  }: Omit<IPendingPurchaseOperationPayload, "type"> & {
    subjectId: string;
    key: string;
  }) {
    const payload: IPendingPurchaseOperationPayload = {
      ...terms,
      type: purchaseOperationType,
    };
    const stored =
      await this.module.action.createOperation<IPurchaseOperationPayload>({
        id: purchaseActionId(key),
        payload,
      });
    if (
      "canceled" in stored.payload ||
      stored.payload.ecommerceModuleOrderId !==
        payload.ecommerceModuleOrderId ||
      stored.payload.requestFingerprint !== payload.requestFingerprint ||
      stored.payload.cartFingerprint !== payload.cartFingerprint ||
      stored.payload.depositWalletId !== payload.depositWalletId
    ) {
      throw new Error("Conflict error. Purchase attempt is unavailable");
    }
    const owner = await this.module.subjectsToActions.create({
      data: { actionId: stored.id, subjectId },
    });
    if (!owner) {
      throw new Error(
        "Conflict error. Purchase attempt ownership was not saved",
      );
    }
  }

  async assertCart(
    subjectId: string,
    identity: IPurchaseIdentity,
    orderId: string,
    expectedFingerprint: string,
  ) {
    const attempt = await this.find(subjectId, identity);
    if (
      !attempt ||
      attempt.orderId !== orderId ||
      attempt.cartFingerprint !== expectedFingerprint
    ) {
      throw new Error("Conflict error. Purchase attempt is unavailable");
    }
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

  private async findByOrder(orderId: string) {
    const [operation] =
      await this.module.action.findOperations<IPendingPurchaseOperationPayload>(
        {
          type: purchaseOperationType,
          payload: { ecommerceModuleOrderId: orderId },
          limit: 1,
        },
      );
    return operation;
  }

  async hasOrder(orderId: string): Promise<boolean> {
    const operation = await this.findByOrder(orderId);
    return Boolean(operation);
  }

  async removeCart(orderId: string) {
    const operation = await this.findByOrder(orderId);
    if (operation) {
      const canceled =
        await this.module.action.updateOperation<ICanceledPurchaseOperationPayload>(
          {
            id: operation.id,
            expiresAt: new Date(Date.now() + purchaseRetentionMs),
            payload: { type: purchaseOperationType, canceled: true },
          },
        );
      if (!canceled) {
        throw new Error(
          "Conflict error. Purchase attempt changed during cart removal",
        );
      }
    }
    await this.ecommerce.order.delete({ id: orderId });
  }
}
