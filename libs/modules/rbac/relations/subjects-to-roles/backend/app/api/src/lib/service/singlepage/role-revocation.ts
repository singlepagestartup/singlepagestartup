import type { Service as OrderService } from "@sps/ecommerce/models/order/backend/app/api/src/lib/service";
import type { Service as OrdersService } from "@sps/rbac/relations/subjects-to-ecommerce-module-orders/backend/app/api/src/lib/service";
import type { Service as ProductsService } from "@sps/rbac/relations/roles-to-ecommerce-module-products/backend/app/api/src/lib/service";
import type { IRevocationDependencies } from "./index";

type WalletOrder = Pick<OrderService, "walletSettlement" | "paymentIntent">;
type ExtendedOrder = Awaited<ReturnType<OrderService["findByIdExtended"]>>;

function readWalletProductRoleIds(metadata?: Record<string, unknown> | null) {
  const snapshot = metadata?.walletSubscription;
  if (
    !snapshot ||
    typeof snapshot !== "object" ||
    !("roleIds" in snapshot) ||
    !("digest" in snapshot) ||
    typeof snapshot.digest !== "string"
  )
    return undefined;
  const ids = snapshot.roleIds;
  if (
    Array.isArray(ids) &&
    ids.every((id): id is string => typeof id === "string" && id.length > 0)
  ) {
    return [...new Set(ids)];
  }
  return undefined;
}

export async function paidWalletSubscriptionRoleIds(
  orderService: WalletOrder,
  order: ExtendedOrder,
) {
  if (
    !order.subscriptionPeriodInvoiceId ||
    !order.ordersToBillingModulePaymentIntents?.some(
      ({ billingModulePaymentIntent }) =>
        billingModulePaymentIntent.paymentIntentsToInvoices.some(
          ({ invoice }) =>
            invoice?.id === order.subscriptionPeriodInvoiceId &&
            invoice.provider === "wallet",
        ),
    )
  ) {
    return undefined;
  }
  const payment = await orderService.walletSettlement.paidPurchase(
    order.id,
    order.subscriptionPeriodInvoiceId,
  );
  if (!payment?.terms.interval) {
    return undefined;
  }
  const intent = await orderService.paymentIntent.findById({
    id: payment.terms.id,
  });
  return readWalletProductRoleIds(intent?.checkoutMetadata);
}

export interface IConstructorProps {
  subjectsToEcommerceModuleOrders: Pick<OrdersService, "find">;
  rolesToEcommerceModuleProducts: Pick<ProductsService, "find">;
  order: Pick<
    OrderService,
    | "findByIdExtended"
    | "findByIdCheckoutAttributes"
    | "revokeSubscription"
    | "walletSettlement"
    | "paymentIntent"
  >;
}

export class Service implements IRevocationDependencies {
  constructor(readonly service: IConstructorProps) {}
  async revoke(grant: Parameters<IRevocationDependencies["revoke"]>[0]) {
    const [owners, requirements] = await Promise.all([
      this.service.subjectsToEcommerceModuleOrders.find({
        params: {
          filters: {
            and: [
              { column: "subjectId", method: "eq", value: grant.subjectId },
            ],
          },
        },
      }),
      this.service.rolesToEcommerceModuleProducts.find({
        params: {
          filters: {
            and: [{ column: "roleId", method: "eq", value: grant.roleId }],
          },
        },
      }),
    ]);
    const products = new Set(
      requirements.map((link) => link.ecommerceModuleProductId),
    );
    for (const owner of owners) {
      const order = await this.service.order.findByIdExtended({
        id: owner.ecommerceModuleOrderId,
      });
      const saved = order
        ? await paidWalletSubscriptionRoleIds(this.service.order, order)
        : undefined;
      if (
        saved
          ? saved.includes(grant.roleId)
          : order?.ordersToProducts?.some((line: { productId: string }) =>
              products.has(line.productId),
            )
      ) {
        await this.service.order.revokeSubscription({
          id: owner.ecommerceModuleOrderId,
        });
      }
    }
  }
  async canFulfill(
    grant: Parameters<IRevocationDependencies["canFulfill"]>[0],
    scope: Parameters<IRevocationDependencies["canFulfill"]>[1],
  ) {
    const [owners, requirements] = await Promise.all([
      this.service.subjectsToEcommerceModuleOrders.find({
        params: {
          filters: {
            and: [
              { column: "subjectId", method: "eq", value: scope.subjectId },
            ],
          },
        },
      }),
      this.service.rolesToEcommerceModuleProducts.find({
        params: {
          filters: {
            and: [{ column: "roleId", method: "eq", value: grant.roleId }],
          },
        },
      }),
    ]);
    if (
      !owners.some((owner) => owner.ecommerceModuleOrderId === scope.orderId)
    ) {
      return false;
    }
    const order = await this.service.order.findByIdExtended({
      id: scope.orderId,
    });
    const products = new Set(
      requirements.map((link) => link.ecommerceModuleProductId),
    );
    if (
      !order ||
      !["delivered", "completed", "canceling", "canceled"].includes(
        order.status,
      )
    ) {
      return false;
    }
    const paidRoles = await paidWalletSubscriptionRoleIds(
      this.service.order,
      order,
    );
    const belongsToOrder = paidRoles
      ? paidRoles.includes(grant.roleId)
      : order.ordersToProducts.some((line) => products.has(line.productId));
    if (!belongsToOrder) {
      return false;
    }
    if (
      ["canceling", "canceled"].includes(order.status) &&
      !order.subscriptionPeriodInvoiceId
    ) {
      return false;
    }
    const now = Date.now();
    for (const owner of owners) {
      if (owner.ecommerceModuleOrderId !== scope.orderId) {
        const active = await this.service.order.findByIdExtended({
          id: owner.ecommerceModuleOrderId,
        });
        if (
          active &&
          ["delivering", "requested_cancelation"].includes(active.status) &&
          !active.subscriptionRevokedAt &&
          active.subscriptionPeriodInvoiceId &&
          new Date(active.subscriptionPeriodEndsAt ?? 0).getTime() > now
        ) {
          const saved = await paidWalletSubscriptionRoleIds(
            this.service.order,
            active,
          );
          if (
            saved
              ? saved.includes(grant.roleId)
              : active.ordersToProducts.some((line) =>
                  products.has(line.productId),
                )
          ) {
            return false;
          }
        }
      }
    }
    const attributes = await this.service.order.findByIdCheckoutAttributes({
      id: scope.orderId,
    });
    return (
      attributes?.type === "one_off" ||
      (attributes?.type === "subscription" &&
        ((["canceling", "canceled"].includes(order.status) &&
          !!order.subscriptionRevokedAt) ||
          (!!order.subscriptionPeriodInvoiceId &&
            now >= new Date(order.subscriptionPeriodEndsAt ?? 0).getTime())))
    );
  }
}
