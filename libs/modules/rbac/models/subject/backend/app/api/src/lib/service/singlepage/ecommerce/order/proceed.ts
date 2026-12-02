import { orderWorkTariff } from "@sps/ecommerce/models/order/sdk/model";
import {
  createMemoryCache,
  RBAC_SECRET_KEY,
  REGISTRATION_GRANT_VARIANT,
} from "@sps/shared-utils";
import { Service as InitialGrantProducts } from "../../billing/initial-grant-products";
import {
  isConfirmedInvoice,
  isWalletDepositPaymentProvider,
  cardInvoiceProvider,
} from "@sps/billing/models/payment-intent/sdk/model";
import type { FindServiceProps } from "@sps/shared-backend-api";
import type { IModel as ITask } from "@sps/crm/models/task/sdk/model";
import { IModel as IEcommerceModuleOrder } from "@sps/ecommerce/models/order/sdk/model";
import { api } from "@sps/rbac/models/subject/sdk/server";
import { IModel as IEcommerceModuleAttributesToBillingModuleCurrencies } from "@sps/ecommerce/relations/attributes-to-billing-module-currencies/sdk/model";
import { IModel as ISubjectsToRoles } from "@sps/rbac/relations/subjects-to-roles/sdk/model";
import type { IModel as IInvoice } from "@sps/billing/models/invoice/sdk/model";
import {
  api as orderApi,
  type IResult as IEcommerceOrderResult,
} from "@sps/ecommerce/models/order/sdk/server";
import { IModel as IBillingModuleCurrency } from "@sps/billing/models/currency/sdk/model";
import { IModel as IFileStorageModuleFile } from "@sps/file-storage/models/file/sdk/model";
import type { SubjectServiceDependencies } from "../../index";
import { Service as SubjectsToEcommerceModuleOrdersService } from "@sps/rbac/relations/subjects-to-ecommerce-module-orders/backend/app/api/src/lib/service";
import { logger } from "@sps/backend-utils";
import type { ICheckout as IEcommerceProductCheckout } from "../product/checkout";
import { Repository } from "../../../../repository";
import type { IRenewal } from "./renewal";
import Decimal from "decimal.js";

const WalletAmount = Decimal.clone({ precision: 56 });

export type IExecuteProps = {
  subjectId?: string;
};

type IExtendedEcommerceModuleOrder = IEcommerceModuleOrder & {
  checkoutAttributesByCurrency: IEcommerceOrderResult["ICheckoutAttributesByCurrencyResult"];
} & IEcommerceOrderResult["IExtendedResult"];

interface ILifecycleProps {
  order: IEcommerceModuleOrder;
  extendedOrder: IExtendedEcommerceModuleOrder;
  subjectToEcommerceModuleOrder: {
    subjectId: string;
    ecommerceModuleOrderId: string;
  };
  existingRolesIds?: string[];
  productsRolesIds?: string[];
  subjectsToRoles?: ISubjectsToRoles[];
}

interface ILifecycleLookup {
  order: Pick<IEcommerceModuleOrder, "id">;
  subjectToEcommerceModuleOrder: ILifecycleProps["subjectToEcommerceModuleOrder"];
}

export interface IPaidFulfillmentEffect {
  accepted: true;
  extendedOrder: IExtendedEcommerceModuleOrder;
  status: string;
  subscriptionCancellationOrderIds?: string[];
}

type ISubjectsToEcommerceModuleOrder = Awaited<
  ReturnType<SubjectsToEcommerceModuleOrdersService["find"]>
>[number];

type IFindFilter = NonNullable<
  NonNullable<FindServiceProps["params"]>["filters"]
>["and"][number];

export const ECOMMERCE_ORDER_PROCEED_BATCH_LIMIT = 100;

export const ECOMMERCE_ORDER_PROCEED_STATUSES = [
  "paid",
  "delivering",
  "requested_cancelation",
  "delivered",
  "expired",
  "canceling",
];

function getBoundedUniqueOrders(orders: IEcommerceModuleOrder[]) {
  const orderById = new Map<string, IEcommerceModuleOrder>();

  for (const order of orders) {
    if (!order.id || orderById.has(order.id)) {
      continue;
    }

    orderById.set(order.id, order);

    if (orderById.size >= ECOMMERCE_ORDER_PROCEED_BATCH_LIMIT) {
      break;
    }
  }

  return {
    orders: Array.from(orderById.values()),
    orderIds: Array.from(orderById.keys()),
  };
}

function groupSubjectOrderRelationsByOrderId(
  subjectsToEcommerceModuleOrders: ISubjectsToEcommerceModuleOrder[],
) {
  const result = new Map<string, ISubjectsToEcommerceModuleOrder[]>();

  for (const subjectToEcommerceModuleOrder of subjectsToEcommerceModuleOrders) {
    const orderId = subjectToEcommerceModuleOrder.ecommerceModuleOrderId;

    if (!orderId) {
      continue;
    }

    result.set(orderId, [
      ...(result.get(orderId) ?? []),
      subjectToEcommerceModuleOrder,
    ]);
  }

  return result;
}

export interface IConstructorProps {
  module: Pick<
    SubjectServiceDependencies["module"],
    | "identity"
    | "role"
    | "subjectsToEcommerceModuleOrders"
    | "subjectsToRoles"
    | "subjectsToSocialModuleProfiles"
    | "subjectsToBillingModuleWallets"
    | "subjectsToBillingModuleCurrencies"
    | "subjectsToIdentities"
  >;
  modules: Pick<
    SubjectServiceDependencies["modules"],
    "billing" | "crm" | "ecommerce" | "notification" | "social"
  >;
  repository: Repository;
  ecommerceProductCheckout: IEcommerceProductCheckout;
  ecommerceOrderRenewal?: IRenewal;
}

export class Service {
  get module() {
    return this.dependencies.module;
  }

  get modules() {
    return this.dependencies.modules;
  }

  protected processingOrderIds = new Set<string>();
  private readonly reportedUnconfirmedPaymentOrders = createMemoryCache({
    ttlMs: 24 * 60 * 60 * 1000,
    maxSize: 10_000,
  });
  private scanCursors = new Map<string, string>();

  private readonly ecommerceOrderRenewal: IRenewal;

  constructor(private readonly dependencies: IConstructorProps) {
    this.ecommerceOrderRenewal =
      dependencies.ecommerceOrderRenewal ?? (async () => ({}));
  }

  async execute(props: IExecuteProps) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY not set");
    }

    const scopeFilters: IFindFilter[] = [];
    if (props.subjectId) {
      const scopedOrderIds = await this.ownedOrderIds(props.subjectId);
      if (!scopedOrderIds.length) return;
      scopeFilters.push({
        column: "id",
        method: "inArray",
        value: scopedOrderIds,
      });
    }
    const candidateOrders = await this.candidateOrders(
      scopeFilters,
      props.subjectId ?? "*",
    );

    const { orders, orderIds } = getBoundedUniqueOrders(candidateOrders ?? []);

    if (!orderIds.length) {
      return;
    }

    const relationFilters: IFindFilter[] = [
      {
        column: "ecommerceModuleOrderId",
        method: "inArray",
        value: orderIds,
      },
    ];

    if (props.subjectId) {
      relationFilters.unshift({
        column: "subjectId",
        method: "eq",
        value: props.subjectId,
      });
    }

    const subjectsToEcommerceModuleOrders =
      await this.module.subjectsToEcommerceModuleOrders.find({
        params: {
          filters: {
            and: relationFilters,
          },
        },
      });

    if (!subjectsToEcommerceModuleOrders?.length) {
      return;
    }

    const subjectsToEcommerceModuleOrdersByOrderId =
      groupSubjectOrderRelationsByOrderId(subjectsToEcommerceModuleOrders);

    for (const order of orders) {
      if (this.processingOrderIds.has(order.id)) {
        continue;
      }

      this.processingOrderIds.add(order.id);

      try {
        const extendedOrder = await this.getExtendedEcommerceModuleOrderById({
          id: order.id,
        });

        const matchingSubjectsToEcommerceModuleOrders =
          subjectsToEcommerceModuleOrdersByOrderId.get(order.id) ?? [];

        for (const subjectToEcommerceModuleOrder of matchingSubjectsToEcommerceModuleOrders) {
          const rbacSubjectsToRoles = await this.module.subjectsToRoles.find({
            params: {
              filters: {
                and: [
                  {
                    column: "subjectId",
                    method: "eq",
                    value: subjectToEcommerceModuleOrder.subjectId,
                  },
                ],
              },
            },
          });

          const existingRolesIds = rbacSubjectsToRoles?.map(
            (rbacSubjectToRole) => rbacSubjectToRole.roleId,
          );

          const productsRolesIds = await this.getProductsRolesIds({
            productIds:
              this.purchasedPrimaryLines(extendedOrder)
                ?.filter((line) => !line.parentLineId)
                ?.map((orderToProduct) => orderToProduct.productId)
                .filter((productId): productId is string =>
                  Boolean(productId),
                ) ?? [],
          });

          if (
            extendedOrder.subscriptionPeriodInvoiceId &&
            !extendedOrder.subscriptionRevokedAt &&
            ["delivering", "delivered", "expired"].includes(
              extendedOrder.status,
            ) &&
            (extendedOrder.status === "expired" ||
              productsRolesIds.every((roleId) =>
                existingRolesIds?.includes(roleId),
              )) &&
            !(await this.isInitialFree(extendedOrder))
          ) {
            try {
              await this.ecommerceOrderRenewal({
                subjectId: subjectToEcommerceModuleOrder.subjectId,
                orderId: order.id,
              });
            } catch (error) {
              logger.error("RBAC next subscription period preparation failed", {
                orderId: order.id,
                error,
              });
            }
          }

          if (extendedOrder.status && extendedOrder.status === "delivered") {
            await this.delivered({
              order: extendedOrder,
              extendedOrder,
              subjectToEcommerceModuleOrder: {
                subjectId: subjectToEcommerceModuleOrder.subjectId,
                ecommerceModuleOrderId:
                  subjectToEcommerceModuleOrder.ecommerceModuleOrderId,
              },
              existingRolesIds,
              productsRolesIds,
              subjectsToRoles: rbacSubjectsToRoles,
            });
          } else if (extendedOrder.status === "paid") {
            if (
              await this.modules.ecommerce.order.work?.findByOrder(order.id)
            ) {
              continue;
            }
            await this.fromPaidStatus({
              order: extendedOrder,
              extendedOrder,
              subjectToEcommerceModuleOrder: {
                subjectId: subjectToEcommerceModuleOrder.subjectId,
                ecommerceModuleOrderId:
                  subjectToEcommerceModuleOrder.ecommerceModuleOrderId,
              },
              existingRolesIds,
              productsRolesIds,
            });
          } else if (
            ["delivering", "requested_cancelation"].includes(
              extendedOrder.status,
            )
          ) {
            if (extendedOrder.status === "requested_cancelation") {
              await this.ecommerceOrderRenewal({
                subjectId: subjectToEcommerceModuleOrder.subjectId,
                orderId: order.id,
                cancel: true,
              });
              await this.modules.ecommerce.order.stopSubscriptionRenewal({
                id: order.id,
              });
            }
          } else if (extendedOrder.status === "canceling") {
            await this.ecommerceOrderRenewal({
              subjectId: subjectToEcommerceModuleOrder.subjectId,
              orderId: order.id,
              cancel: true,
            });
            if (extendedOrder.subscriptionPeriodInvoiceId) {
              await this.modules.ecommerce.order.stopSubscriptionRenewal({
                id: order.id,
              });
            }
            await this.dependencies.repository.withOrderDelivery(
              {
                subjectId: subjectToEcommerceModuleOrder.subjectId,
                orderId: order.id,
              },
              async () => {
                await this.modules.ecommerce.order.lockForLifecycle({
                  id: order.id,
                });
                const current = await this.freshLifecycleProps({
                  order,
                  extendedOrder: await this.getExtendedEcommerceModuleOrderById(
                    { id: order.id },
                  ),
                  subjectToEcommerceModuleOrder: {
                    subjectId: subjectToEcommerceModuleOrder.subjectId,
                    ecommerceModuleOrderId: order.id,
                  },
                });
                if (!current || current.order.status !== "canceling") {
                  return;
                }
                const extendedOrder = current.extendedOrder;
                if (
                  extendedOrder.paymentFailureCanceledAt &&
                  !extendedOrder.subscriptionRevokedAt &&
                  !extendedOrder.subscriptionPeriodInvoiceId &&
                  !extendedOrder.subscriptionPeriodStartsAt &&
                  !extendedOrder.subscriptionPeriodEndsAt
                ) {
                  // A late settlement is completed by the ordinary Order check,
                  // including the project's payment hook and receipt side effects.
                  const confirmed =
                    extendedOrder.ordersToBillingModulePaymentIntents.some(
                      ({ billingModulePaymentIntent: intent }) =>
                        intent.paymentIntentsToInvoices.some(({ invoice }) =>
                          isConfirmedInvoice(intent, invoice),
                        ),
                    );
                  if (confirmed) {
                    return;
                  }
                  await this.modules.ecommerce.order.transitionPaymentStatus({
                    id: order.id,
                    expectedStatus: current.order.status,
                    expectedUpdatedAt: current.order.updatedAt,
                    status: "canceled",
                  });
                  return;
                }
                const activated = Boolean(
                  extendedOrder.subscriptionPeriodInvoiceId,
                );
                // Payment failure can cancel an order that never granted access.
                const productsRolesIds = activated
                  ? (current.productsRolesIds ?? [])
                  : [];
                const existingRolesIds = current.existingRolesIds ?? [];
                const rbacSubjectsToRoles = current.subjectsToRoles ?? [];

                let revokedOrder: IEcommerceModuleOrder | undefined;
                if (activated) {
                  revokedOrder =
                    await this.modules.ecommerce.order.revokeSubscription({
                      id: order.id,
                    });
                }
                const preservedRoles = await this.otherActiveOrderRoles({
                  subjectId: subjectToEcommerceModuleOrder.subjectId,
                  orderId: order.id,
                  existingRolesIds: existingRolesIds ?? [],
                });
                const toRemoveRolesIds = productsRolesIds?.filter(
                  (productRoleId) =>
                    productRoleId &&
                    existingRolesIds?.includes(productRoleId) &&
                    !preservedRoles.has(productRoleId),
                );

                if (existingRolesIds?.length) {
                  for (const existingRoleId of existingRolesIds) {
                    if (!toRemoveRolesIds.includes(existingRoleId)) {
                      continue;
                    }

                    const toRemoveSubjectToRole = rbacSubjectsToRoles?.find(
                      (rbacSubjectToRole) => {
                        return rbacSubjectToRole.roleId === existingRoleId;
                      },
                    );

                    if (!toRemoveSubjectToRole) {
                      continue;
                    }

                    await this.module.subjectsToRoles.deleteForOrderFulfillment(
                      {
                        id: toRemoveSubjectToRole.id,
                        subjectId: subjectToEcommerceModuleOrder.subjectId,
                        orderId: order.id,
                      },
                    );
                  }
                }

                await this.modules.ecommerce.order.update({
                  id: order.id,
                  data: {
                    ...extendedOrder,
                    ...revokedOrder,
                    status: "canceled",
                  },
                });
              },
            );
          }
        }
      } catch (error: any) {
        logger.error("RBAC ecommerce order proceed failed", {
          orderId: order.id,
          orderStatus: order.status,
          subjectId: props.subjectId,
          error,
        });
      } finally {
        this.processingOrderIds.delete(order.id);
      }
    }
  }

  private async ownedOrderIds(subjectId: string): Promise<string[]> {
    const ids = new Set<string>();
    let offset = 0;
    let hasMore = true;
    while (hasMore) {
      const page = await this.module.subjectsToEcommerceModuleOrders.find({
        params: {
          filters: {
            and: [{ column: "subjectId", method: "eq", value: subjectId }],
          },
          limit: ECOMMERCE_ORDER_PROCEED_BATCH_LIMIT,
          offset,
          orderBy: { and: [{ column: "id", method: "asc" }] },
        },
      });
      for (const link of page ?? []) {
        if (link.subjectId === subjectId && link.ecommerceModuleOrderId) {
          ids.add(link.ecommerceModuleOrderId);
        }
      }
      hasMore = page?.length === ECOMMERCE_ORDER_PROCEED_BATCH_LIMIT;
      offset += ECOMMERCE_ORDER_PROCEED_BATCH_LIMIT;
    }
    return Array.from(ids);
  }

  private async candidateOrders(
    scope: IFindFilter[],
    cursorKey: string,
  ): Promise<IEcommerceModuleOrder[]> {
    const priorityKey = `priority:${cursorKey}`;
    const recurringKey = `recurring:${cursorKey}`;
    const priority = await this.candidatePage(
      scope,
      priorityKey,
      ["paid", "delivered", "canceling"],
      ECOMMERCE_ORDER_PROCEED_BATCH_LIMIT,
    );
    // Keep renewals moving even when a full batch of paid orders is waiting for confirmation.
    const remaining = Math.max(
      1,
      ECOMMERCE_ORDER_PROCEED_BATCH_LIMIT - priority.length,
    );
    const recurring = await this.candidatePage(
      scope,
      recurringKey,
      ["delivering", "requested_cancelation", "expired"],
      remaining,
    );
    const selected = priority.slice(
      0,
      ECOMMERCE_ORDER_PROCEED_BATCH_LIMIT - recurring.length,
    );
    this.rememberLastOrder(priorityKey, selected);
    this.rememberLastOrder(recurringKey, recurring);
    return [...selected, ...recurring];
  }

  private async candidatePage(
    scope: IFindFilter[],
    key: string,
    statuses: string[],
    limit: number,
  ): Promise<IEcommerceModuleOrder[]> {
    const after = this.scanCursors.get(key);
    const read = (cursor?: string) => {
      const filters: IFindFilter[] = [
        ...scope,
        { column: "status", method: "inArray", value: statuses },
      ];
      if (cursor) {
        filters.push({ column: "id", method: "gt", value: cursor });
      }
      return this.modules.ecommerce.order.find({
        params: {
          filters: { and: filters },
          limit,
          orderBy: { and: [{ column: "id", method: "asc" }] },
        },
      });
    };
    let page = await read(after);
    if (!page?.length && after) {
      page = await read();
    }
    const valid = (page ?? []).filter((order) =>
      statuses.includes(order.status),
    );
    return getBoundedUniqueOrders(valid).orders.slice(0, limit);
  }

  private rememberLastOrder(key: string, page: IEcommerceModuleOrder[]) {
    this.scanCursors.delete(key);
    const last = page.at(-1);
    if (last) {
      this.scanCursors.set(key, last.id);
      if (this.scanCursors.size > 512) {
        this.scanCursors.delete(this.scanCursors.keys().next().value!);
      }
    }
  }

  private async invitedProfilesCount(subjectId: string) {
    const profiles = await this.module.subjectsToSocialModuleProfiles.find({
      params: {
        filters: {
          and: [{ column: "subjectId", method: "eq", value: subjectId }],
        },
      },
    });
    const invited = new Set<string>();
    for (const profile of profiles) {
      const suffix = `-invitedby-${profile.socialModuleProfileId}`;
      const links = await this.modules.social.attribute.find({
        params: {
          filters: {
            and: [{ column: "slug", method: "ilike", value: suffix }],
          },
        },
      });
      for (const { slug } of links) {
        if (slug.endsWith(suffix) && slug.length > suffix.length) {
          invited.add(slug.slice(0, -suffix.length));
        }
      }
    }
    return invited.size;
  }

  async collectTopupCurrencies(props: {
    includeReferralCredit?: boolean;
    extendedOrder: IExtendedEcommerceModuleOrder;
    subjectToEcommerceModuleOrder: {
      subjectId: string;
      ecommerceModuleOrderId: string;
    };
  }): Promise<
    {
      billingModuleCurrencyId: string;
      billingModuleCurrency: IBillingModuleCurrency;
      amount: string;
    }[]
  > {
    const currencies = new Map<
      string,
      {
        billingModuleCurrencyId: string;
        billingModuleCurrency: IBillingModuleCurrency;
        amount: string;
      }
    >();
    const referralCredits = new Map<string, string>();
    for (const line of this.purchasedPrimaryLines(props.extendedOrder)) {
      if (line.parentLineId) {
        continue;
      }
      const quantity = Number(line.quantity ?? 1);
      if (!Number.isSafeInteger(quantity) || quantity <= 0)
        throw new Error(
          "Validation error. Topup quantity must be a positive integer",
        );
      for (const { attribute } of line.product.productsToAttributes ?? []) {
        const keys = attribute.attributeKeysToAttribute ?? [];
        const baseCredit = keys.some(
          ({ attributeKey }) => attributeKey?.type === "topup",
        );
        const referralCredit =
          props.includeReferralCredit &&
          keys.some(
            ({ attributeKey }) => attributeKey?.type === "referral-topup",
          );
        if (!baseCredit && !referralCredit) {
          continue;
        }
        if (baseCredit && referralCredit) {
          throw new Error(
            "Configuration error. Use separate attributes for a wallet credit and a referral credit",
          );
        }
        if (
          typeof attribute.number !== "string" ||
          !attribute.number.trim() ||
          !Number.isFinite(Number(attribute.number)) ||
          Number(attribute.number) <= 0
        ) {
          throw new Error(
            "Validation error. Topup amount must be finite and positive",
          );
        }
        const amount = new WalletAmount(attribute.number.trim());
        const links = attribute.attributesToBillingModuleCurrencies ?? [];
        if (!links.length)
          throw new Error("Configuration error. Topup currency is missing");
        const seen = new Set<string>();
        for (const link of links) {
          if (
            !link.billingModuleCurrency ||
            seen.has(link.billingModuleCurrencyId)
          )
            throw new Error(
              "Configuration error. Topup currency is missing or duplicated",
            );
          seen.add(link.billingModuleCurrencyId);
          if (referralCredit) {
            const previous = referralCredits.get(link.billingModuleCurrencyId);
            if (!previous || amount.gt(previous)) {
              referralCredits.set(
                link.billingModuleCurrencyId,
                amount.toFixed(),
              );
            }
            continue;
          }

          const previous = currencies.get(link.billingModuleCurrencyId);
          const total = amount.times(quantity).plus(previous?.amount ?? 0);
          if (!Number.isFinite(total.toNumber()) || total.lte(0)) {
            throw new Error(
              "Validation error. Topup total must be finite and positive",
            );
          }
          currencies.set(link.billingModuleCurrencyId, {
            billingModuleCurrencyId: link.billingModuleCurrencyId,
            billingModuleCurrency: link.billingModuleCurrency,
            amount: total.toFixed(),
          });
        }
      }
    }
    if (referralCredits.size) {
      const count = await this.invitedProfilesCount(
        props.subjectToEcommerceModuleOrder.subjectId,
      );
      for (const [currencyId, bonus] of referralCredits) {
        const credit = currencies.get(currencyId);
        if (credit) {
          credit.amount = new WalletAmount(bonus)
            .times(count)
            .plus(credit.amount)
            .toFixed();
        }
      }
    }
    return [...currencies.values()];
  }

  protected reportUnconfirmedPayment(props: {
    order: IEcommerceModuleOrder;
    subjectId: string;
  }) {
    const reportKey = `${props.order.id}:${props.order.status}`;

    if (this.reportedUnconfirmedPaymentOrders.get(reportKey)) {
      return;
    }

    this.reportedUnconfirmedPaymentOrders.set(reportKey, true);

    logger.error(
      "RBAC ecommerce order proceed skipped an order without a confirmed payment",
      {
        orderId: props.order.id,
        orderStatus: props.order.status,
        subjectId: props.subjectId,
      },
    );
  }

  private purchasedPrimaryLines(order: IExtendedEcommerceModuleOrder) {
    const payments = order.ordersToBillingModulePaymentIntents ?? [];
    const snapshots = payments.filter((payment) => payment.purchaseSnapshot);
    if (!snapshots.length) {
      return order.ordersToProducts.filter((line) => !line.parentLineId);
    }
    const purchased = new Map<string, number>();
    for (const payment of snapshots) {
      const intent = payment.billingModulePaymentIntent;
      if (
        payment.orderLineId &&
        payment.purchaseSnapshot?.charge.role === "product" &&
        intent.paymentIntentsToInvoices.some(({ invoice }) =>
          isConfirmedInvoice(intent, invoice),
        )
      ) {
        purchased.set(
          payment.orderLineId,
          payment.purchaseSnapshot.charge.quantity,
        );
      }
    }
    return order.ordersToProducts
      .filter((line) => purchased.has(line.id))
      .map((line) => ({ ...line, quantity: purchased.get(line.id)! }));
  }

  private async isInitialFree(order: IExtendedEcommerceModuleOrder) {
    if (order.variant === REGISTRATION_GRANT_VARIANT) {
      return true;
    }
    if (!order.ordersToProducts.length) {
      return false;
    }
    if (
      order.ordersToProducts.some((line) => line.offerId) ||
      order.checkoutAttributesByCurrency.amount !== 0 ||
      order.ordersToBillingModulePaymentIntents.some(
        ({ billingModulePaymentIntent: intent }) =>
          intent.amount > 0 ||
          intent.paymentIntentsToInvoices.some(
            ({ invoice }) => invoice.amount > 0,
          ),
      )
    ) {
      return false;
    }
    return new InitialGrantProducts(
      this.modules.ecommerce.storesToProducts,
    ).includesAny(
      order.ordersToProducts.map((line) => line.productId),
      { legacyHistoryOnly: true },
    );
  }

  private async freeDeliveryEligible(props: ILifecycleProps) {
    if (!(await this.isInitialFree(props.extendedOrder))) {
      return true;
    }
    if (
      props.extendedOrder.ordersToProducts.length !== 1 ||
      Number(props.extendedOrder.ordersToProducts[0].quantity ?? 1) !== 1
    )
      throw new Error(
        "Validation error. Initial Free must contain exactly one unit of its internal Product",
      );
    const identities = await this.module.subjectsToIdentities.find({
      params: {
        filters: {
          and: [
            {
              column: "subjectId",
              method: "eq",
              value: props.subjectToEcommerceModuleOrder.subjectId,
            },
          ],
        },
      },
    });
    if (!identities.length)
      throw new Error(
        "Permission error. Initial Free requires a registered Subject",
      );
    const owned = await this.module.subjectsToEcommerceModuleOrders.find({
      params: {
        filters: {
          and: [
            {
              column: "subjectId",
              method: "eq",
              value: props.subjectToEcommerceModuleOrder.subjectId,
            },
          ],
        },
      },
    });
    const ids = owned
      .filter(
        (link) =>
          link.subjectId === props.subjectToEcommerceModuleOrder.subjectId,
      )
      .map((link) => link.ecommerceModuleOrderId);
    const lines = await this.modules.ecommerce.ordersToProducts.find({
      params: {
        filters: {
          and: [
            { column: "orderId", method: "inArray", value: ids },
            {
              column: "productId",
              method: "eq",
              value: props.extendedOrder.ordersToProducts[0].productId,
            },
          ],
        },
      },
    });
    let freeIds = [...new Set(lines.map((line) => line.orderId))];
    if (freeIds.length > 1) {
      const storeLinks = await this.modules.ecommerce.storesToOrders.find({
        params: {
          filters: {
            and: [{ column: "orderId", method: "inArray", value: freeIds }],
          },
        },
      });
      const issuer = storeLinks.find((link) => link.orderId === props.order.id);
      if (issuer) {
        const linkedOrders = new Set(storeLinks.map((link) => link.orderId));
        const sameStore = new Set(
          storeLinks
            .filter((link) => link.storeId === issuer.storeId)
            .map((link) => link.orderId),
        );
        freeIds = freeIds.filter(
          (id) => sameStore.has(id) || !linkedOrders.has(id),
        );
      }
    }
    const orders = await this.modules.ecommerce.order.find({
      params: {
        filters: { and: [{ column: "id", method: "inArray", value: freeIds }] },
      },
    });
    const candidates = orders.filter(
      (order) =>
        freeIds.includes(order.id) &&
        (props.order.variant !== REGISTRATION_GRANT_VARIANT ||
          order.variant === REGISTRATION_GRANT_VARIANT),
    );
    if (
      candidates.some(
        (order) =>
          order.id !== props.order.id &&
          (order.subscriptionPeriodInvoiceId ||
            !["new", "paying", "paid"].includes(order.status)),
      )
    )
      return false;
    candidates.sort(
      (a, b) =>
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() ||
        a.id.localeCompare(b.id),
    );
    return (
      !props.order.subscriptionPeriodInvoiceId &&
      candidates[0]?.id === props.order.id
    );
  }

  /** Internal orchestration only: caller owns the common Subject transaction. */
  async fulfillPaidOrderInTransaction(scope: {
    subjectId: string;
    orderId: string;
  }): Promise<IPaidFulfillmentEffect | undefined> {
    await this.dependencies.repository.lockOrderDelivery(scope);
    await this.modules.ecommerce.order.lockForLifecycle({ id: scope.orderId });
    const extendedOrder = await this.getExtendedEcommerceModuleOrderById({
      id: scope.orderId,
    });
    const current = await this.freshLifecycleProps({
      order: extendedOrder,
      extendedOrder,
      subjectToEcommerceModuleOrder: {
        subjectId: scope.subjectId,
        ecommerceModuleOrderId: scope.orderId,
      },
    });
    if (!current || !["paid", "expired"].includes(current.order.status)) return;
    return this.applyPaidStatus(current);
  }

  async dispatchPaidEffects(result: IPaidFulfillmentEffect) {
    for (const id of result.subscriptionCancellationOrderIds ?? []) {
      try {
        await this.modules.ecommerce.order.stopSubscriptionRenewal({ id });
      } catch (error) {
        logger.error("RBAC subscription provider cancellation is pending", {
          orderId: id,
          error,
        });
      }
    }
    await this.notifyAdmin({
      extendedEcommerceModuleOrder: result.extendedOrder,
      status: result.status,
    }).catch(() => undefined);
    await this.notifyOrderOwner({
      extendedEcommerceModuleOrder: result.extendedOrder,
      status: result.status,
    }).catch(() => undefined);
  }

  async fromPaidStatus(props: ILifecycleProps) {
    const scope = {
      subjectId: props.subjectToEcommerceModuleOrder.subjectId,
      orderId: props.order.id,
    };
    const result = await this.dependencies.repository.withOrderDelivery(
      scope,
      () => this.fulfillPaidOrderInTransaction(scope),
    );
    if (result) await this.dispatchPaidEffects(result);
  }

  async completeTestWalletDeposits(
    subjectId: string,
    orderIds: string[],
    invoices: IInvoice[],
  ) {
    const billing = this.modules.billing;
    const order = this.modules.ecommerce.order;
    const result = new Map(invoices.map((invoice) => [invoice.id, invoice]));
    for (const invoice of invoices.filter(
      (invoice) => invoice.provider === "dummy",
    )) {
      const references = await billing.paymentIntentsToInvoices.find({
        params: {
          filters: {
            and: [{ column: "invoiceId", method: "eq", value: invoice.id }],
          },
        },
      });
      if (references.length !== 1) continue;
      const intent = await order.paymentIntent.findById({
        id: references[0].paymentIntentId,
      });
      if (
        intent?.checkoutProvider !== "dummy" ||
        intent.checkoutMetadata?.testWalletDeposit !== true ||
        intent.type !== "one_off"
      )
        continue;
      if (!order.paymentIntent.isProviderAllowed({ provider: "dummy" })) {
        throw new Error(
          "Validation error. Dummy payment provider is unavailable",
        );
      }
      const allocations = await order.ordersToBillingModulePaymentIntents.find({
        params: {
          filters: {
            and: [
              {
                column: "billingModulePaymentIntentId",
                method: "eq",
                value: intent.id,
              },
            ],
          },
        },
      });
      const deposits = allocations.filter(
        (link) => link.purchaseSnapshot?.depositWalletId,
      );
      if (
        !deposits.length ||
        allocations.some((link) => !orderIds.includes(link.orderId)) ||
        deposits.some(
          (link) => link.purchaseSnapshot?.purchaseType !== "one_off",
        )
      ) {
        throw new Error(
          "Conflict error. Test invoice does not match the wallet deposit",
        );
      }
      const paid = await order.paymentIntent.settlePayment({
        invoiceId: invoice.id,
        paymentIntentId: intent.id,
        provider: "dummy",
        amount: intent.amount,
      });
      for (const orderId of new Set(
        deposits
          .filter((link) => !link.depositCreditedAt)
          .map((link) => link.orderId),
      )) {
        await orderApi.check({
          id: orderId,
          data: {},
          options: { headers: { "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY! } },
        });
        const scope = { subjectId, orderId };
        const effect = await this.dependencies.repository.withOrderDelivery(
          scope,
          () => this.fulfillPaidOrderInTransaction(scope),
        );
        if (effect) {
          await this.dispatchPaidEffects(effect);
        } else {
          for (const deposit of deposits.filter(
            (link) => link.orderId === orderId,
          )) {
            const current =
              await order.ordersToBillingModulePaymentIntents.findById({
                id: deposit.id,
              });
            if (!current?.depositCreditedAt) {
              throw new Error(
                "Conflict error. Wallet deposit has not been credited",
              );
            }
          }
        }
      }
      result.set(invoice.id, paid);
    }
    return [...result.values()];
  }

  private async creditPaidDeposits(props: ILifecycleProps) {
    for (const link of props.extendedOrder
      .ordersToBillingModulePaymentIntents) {
      const snapshot = link.purchaseSnapshot;
      const walletId = snapshot?.depositWalletId;
      if (!walletId || !snapshot || link.depositCreditedAt) {
        continue;
      }
      const intent = link.billingModulePaymentIntent;
      const invoices = intent.paymentIntentsToInvoices
        .map(({ invoice }) => invoice)
        .filter((invoice) => isConfirmedInvoice(intent, invoice));
      if (!invoices.length) {
        continue;
      }
      const payment = await this.modules.ecommerce.order.paymentIntent.findById(
        { id: intent.id },
      );
      const amount = new WalletAmount(snapshot.amount);
      if (
        !link.orderLineId ||
        snapshot.charge.role !== "product" ||
        snapshot.purchaseType !== "one_off" ||
        !payment ||
        payment.status !== "succeeded" ||
        payment.type !== "one_off" ||
        !isWalletDepositPaymentProvider(payment.checkoutProvider) ||
        (payment.checkoutProvider === "dummy" &&
          !this.modules.ecommerce.order.paymentIntent.isProviderAllowed({
            provider: "dummy",
          })) ||
        payment.checkoutCurrencyId !== snapshot.currencyId ||
        !amount.isFinite() ||
        amount.lte(0) ||
        !amount.eq(snapshot.orderAmount) ||
        !amount.eq(snapshot.charge.amount) ||
        amount.gt(intent.amount) ||
        !invoices.some(
          (invoice) =>
            invoice &&
            invoice.provider ===
              cardInvoiceProvider(payment.checkoutProvider) &&
            new WalletAmount(invoice.amount).eq(payment.amount),
        )
      ) {
        throw new Error(
          "Conflict error. The confirmed external payment does not match the wallet deposit",
        );
      }
      const owner =
        await this.module.subjectsToBillingModuleWallets.forWallet(walletId);
      if (owner?.subjectId !== props.subjectToEcommerceModuleOrder.subjectId) {
        throw new Error(
          "Conflict error. The deposit wallet no longer belongs to the order owner",
        );
      }
      const claimed =
        await this.modules.ecommerce.order.ordersToBillingModulePaymentIntents.claimDeposit(
          link.id,
          link.orderLineId,
        );
      if (claimed) {
        await this.modules.billing.transaction.creditExternal({
          walletId,
          currencyId: snapshot.currencyId,
          amount: amount.toFixed(),
          operationKey: link.orderLineId,
          purpose:
            payment.checkoutProvider === "dummy"
              ? "test-deposit"
              : "card-deposit",
        });
      }
    }
  }

  private async applyPaidStatus(
    props: ILifecycleProps,
  ): Promise<IPaidFulfillmentEffect | undefined> {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY not set");
    }

    const paidInvoices =
      props.extendedOrder.ordersToBillingModulePaymentIntents.flatMap(
        ({ billingModulePaymentIntent: intent }) =>
          intent.paymentIntentsToInvoices
            .map(({ invoice }) => invoice)
            .filter((invoice) => isConfirmedInvoice(intent, invoice)),
      );
    const walletPurchase =
      !paidInvoices.length &&
      props.extendedOrder.checkoutAttributesByCurrency.type === "one_off" &&
      (await this.modules.ecommerce.order.walletSettlement.hasPostedPurchase(
        props.order.id,
        async (walletId) =>
          (await this.module.subjectsToBillingModuleWallets.forWallet(walletId))
            ?.subjectId === props.subjectToEcommerceModuleOrder.subjectId,
      ));
    if (!paidInvoices.length && !walletPurchase) {
      this.reportUnconfirmedPayment({
        order: props.order,
        subjectId: props.subjectToEcommerceModuleOrder.subjectId,
      });
      return;
    }

    await this.creditPaidDeposits(props);
    const free = await this.isInitialFree(props.extendedOrder);
    if (free && !(await this.freeDeliveryEligible(props))) {
      return;
    }
    if (
      free &&
      (props.extendedOrder.checkoutAttributesByCurrency.amount !== 0 ||
        paidInvoices.some((invoice) => invoice!.amount !== 0))
    )
      throw new Error(
        "Validation error. Initial Free settlement must be zero-priced",
      );
    const subscription =
      props.extendedOrder.checkoutAttributesByCurrency.type === "subscription";
    const activated = Boolean(props.order.subscriptionPeriodInvoiceId);
    if (subscription && props.order.subscriptionRevokedAt) return;
    const resumeExpired =
      activated &&
      props.order.status === "expired" &&
      !props.order.subscriptionRevokedAt;
    if (
      subscription &&
      activated &&
      !resumeExpired &&
      props.productsRolesIds?.some(
        (roleId) => !props.existingRolesIds?.includes(roleId),
      )
    )
      return;

    if (
      subscription &&
      !(await this.modules.ecommerce.order.assertSubscriptionPayment({
        id: props.order.id,
      }))
    )
      return;

    const newRolesIds = props.productsRolesIds?.filter(
      (productRoleId) =>
        productRoleId && !props.existingRolesIds?.includes(productRoleId),
    );

    if (newRolesIds?.length && (!subscription || !activated || resumeExpired)) {
      for (const newRoleId of newRolesIds) {
        await this.module.subjectsToRoles.create({
          data: {
            subjectId: props.subjectToEcommerceModuleOrder.subjectId,
            roleId: newRoleId,
          },
        });
      }
    }

    const topupCurrencies = await this.collectTopupCurrencies({
      includeReferralCredit: !free,
      extendedOrder: props.extendedOrder,
      subjectToEcommerceModuleOrder: props.subjectToEcommerceModuleOrder,
    });

    if (subscription) {
      const freshGrants = await this.module.subjectsToRoles.find({
        params: {
          filters: {
            and: [
              {
                column: "subjectId",
                method: "eq",
                value: props.subjectToEcommerceModuleOrder.subjectId,
              },
            ],
          },
        },
      });
      if (
        props.productsRolesIds?.some(
          (roleId) => !freshGrants.some((grant) => grant.roleId === roleId),
        )
      )
        return;
      const period =
        await this.modules.ecommerce.order.acceptSubscriptionPeriod({
          id: props.order.id,
          expectedInvoiceId: props.order.subscriptionPeriodInvoiceId ?? null,
        });
      if (!period.accepted) return;
      props = { ...props, order: period.order };
    }

    if (topupCurrencies.length) {
      const subjectsToBillingModuleCurrencies =
        await this.module.subjectsToBillingModuleCurrencies.find({
          params: {
            filters: {
              and: [
                {
                  column: "subjectId",
                  method: "eq",
                  value: props.subjectToEcommerceModuleOrder.subjectId,
                },
              ],
            },
          },
        });

      for (const topupCurrency of topupCurrencies) {
        const existingSubjectToBillingModuleCurrency =
          subjectsToBillingModuleCurrencies?.find(
            (subjectsToBillingModuleCurrency) => {
              return (
                subjectsToBillingModuleCurrency.billingModuleCurrencyId ===
                topupCurrency.billingModuleCurrency.id
              );
            },
          );

        const topupAmount = new WalletAmount(topupCurrency.amount);

        if (existingSubjectToBillingModuleCurrency) {
          const credited =
            await this.module.subjectsToBillingModuleCurrencies.updateAmountIfUnchanged(
              {
                id: existingSubjectToBillingModuleCurrency.id,
                expectedAmount: existingSubjectToBillingModuleCurrency.amount,
                amount: topupAmount
                  .plus(existingSubjectToBillingModuleCurrency.amount)
                  .toFixed(),
              },
            );
          if (!credited)
            throw new Error(
              "Conflict error. Subject balance changed during order delivery",
            );
        } else {
          await this.module.subjectsToBillingModuleCurrencies.create({
            data: {
              subjectId: props.subjectToEcommerceModuleOrder.subjectId,
              billingModuleCurrencyId: topupCurrency.billingModuleCurrency.id,
              amount: topupAmount.toFixed(),
            },
          });
        }
      }
    }

    const updateEcommerceOrderData = { ...props.order, status: "approving" };

    if (
      props.extendedOrder.checkoutAttributesByCurrency.type == "subscription"
    ) {
      updateEcommerceOrderData.status = props.order.status;
    }

    if (!subscription) {
      await this.modules.ecommerce.order.update({
        id: props.order.id,
        data: updateEcommerceOrderData,
      });
    }

    let subscriptionCancellationOrderIds: string[] = [];
    if (subscription && !free) {
      subscriptionCancellationOrderIds =
        await this.requestOtherSubscriptionCancellation(props, !activated);
      if (subscriptionCancellationOrderIds.includes(props.order.id)) {
        updateEcommerceOrderData.status = "requested_cancelation";
      }
    }

    return {
      accepted: true,
      extendedOrder: props.extendedOrder,
      status: updateEcommerceOrderData.status,
      subscriptionCancellationOrderIds,
    };
  }

  private async requestOtherSubscriptionCancellation(
    props: ILifecycleProps,
    cancelOtherProducts: boolean,
  ) {
    const ownedOrderIds = await this.ownedOrderIds(
      props.subjectToEcommerceModuleOrder.subjectId,
    );
    const otherIds = ownedOrderIds.filter((id) => id !== props.order.id);
    if (!otherIds.length) {
      return [];
    }
    const now = Date.now();
    const cancellableStatuses = [
      "paid",
      "approving",
      "packaging",
      "delivering",
      "delivered",
      "requested_cancelation",
    ];
    const renewableStatuses = [...cancellableStatuses, "expired"];
    const candidates = await this.modules.ecommerce.order.find({
      params: {
        filters: {
          and: [
            { column: "id", method: "inArray", value: otherIds },
            { column: "type", method: "eq", value: "history" },
            { column: "status", method: "inArray", value: renewableStatuses },
            { column: "subscriptionRevokedAt", method: "isNull", value: null },
            {
              column: "subscriptionPeriodInvoiceId",
              method: "isNotNull",
              value: null,
            },
          ],
        },
        orderBy: { and: [{ column: "id", method: "asc" }] },
      },
    });
    const productIds = new Set(
      this.purchasedPrimaryLines(props.extendedOrder).map(
        (line) => line.productId,
      ),
    );
    const cancellations = new Set<string>();
    const currentShared =
      await this.modules.ecommerce.order.hasSharedSubscriptionRenewal({
        id: props.order.id,
      });
    let currentSuperseded = false;
    const subscriptionRootId = await this.subscriptionRootId(props.order);
    for (const candidate of candidates) {
      const id = candidate.id;
      if (!otherIds.includes(id)) {
        continue;
      }
      await this.modules.ecommerce.order.lockForLifecycle({ id });
      const other = await this.modules.ecommerce.order.findById({ id });
      if (
        !other ||
        other.type !== "history" ||
        !renewableStatuses.includes(other.status) ||
        other.subscriptionRevokedAt ||
        !other.subscriptionPeriodInvoiceId ||
        !other.subscriptionPeriodEndsAt
      ) {
        continue;
      }
      if ((await this.subscriptionRootId(other)) === subscriptionRootId) {
        continue;
      }
      const owners = await this.module.subjectsToEcommerceModuleOrders.find({
        params: {
          filters: {
            and: [
              { column: "ecommerceModuleOrderId", method: "eq", value: id },
            ],
          },
        },
      });
      if (
        !owners.length ||
        owners.some(
          (owner) =>
            owner.subjectId !== props.subjectToEcommerceModuleOrder.subjectId,
        )
      ) {
        continue;
      }
      const extended = await this.getExtendedEcommerceModuleOrderById({ id });
      if (extended.checkoutAttributesByCurrency.type !== "subscription") {
        continue;
      }
      const sameProducts =
        extended.ordersToProducts.length ===
          props.extendedOrder.ordersToProducts.length &&
        extended.ordersToProducts.every((line) =>
          productIds.has(line.productId),
        );
      if (sameProducts) {
        const otherShared =
          await this.modules.ecommerce.order.hasSharedSubscriptionRenewal({
            id,
          });
        const otherIsNewer =
          new Date(other.createdAt).getTime() >
            new Date(props.order.createdAt).getTime() ||
          (new Date(other.createdAt).getTime() ===
            new Date(props.order.createdAt).getTime() &&
            id > props.order.id);
        if (
          (otherShared && !currentShared) ||
          (otherShared === currentShared && otherIsNewer)
        ) {
          currentSuperseded = true;
          continue;
        }
        if (otherShared) {
          continue;
        }
      } else if (
        !cancelOtherProducts ||
        extended.ordersToProducts.some((line) => productIds.has(line.productId))
      ) {
        continue;
      }
      const coverageEnded =
        other.status === "expired" ||
        new Date(other.subscriptionPeriodEndsAt).getTime() <= now;
      if (coverageEnded && !sameProducts) {
        continue;
      }
      // A locally expired subscription may still have a live provider contract.
      await this.modules.ecommerce.order.update({
        id,
        data: {
          ...other,
          status: coverageEnded ? "canceling" : "requested_cancelation",
        },
      });
      cancellations.add(id);
    }
    if (currentSuperseded && !currentShared) {
      await this.modules.ecommerce.order.update({
        id: props.order.id,
        data: { ...props.order, status: "requested_cancelation" },
      });
      cancellations.add(props.order.id);
    }
    return Array.from(cancellations);
  }

  private async subscriptionRootId(
    order: IEcommerceModuleOrder,
  ): Promise<string> {
    const seen = new Set<string>();
    let current = order;
    while (current.subscriptionSourceOrderId) {
      if (seen.has(current.id)) {
        throw new Error("Conflict error. Subscription period chain is cyclic");
      }
      seen.add(current.id);
      const parent = await this.modules.ecommerce.order.findById({
        id: current.subscriptionSourceOrderId,
      });
      if (!parent) {
        throw new Error(
          "Conflict error. Subscription period source is unavailable",
        );
      }
      current = parent;
    }
    return current.id;
  }

  async completeDeliveredTask(task: ITask) {
    if (
      !task.orderId ||
      task.status !== "closed" ||
      task.outcome !== "completed"
    ) {
      return;
    }
    const work = await this.modules.ecommerce.order.work.findByOrder(
      task.orderId,
    );
    if (
      !work ||
      work.taskId !== task.id ||
      work.storeId !== task.storeId ||
      work.orderId !== task.orderId ||
      work.customerId !== task.customerId
    ) {
      return;
    }
    if (orderWorkTariff(work)) {
      await this.modules.ecommerce.order.work.completeMeteredDiscussion(
        work,
        async () => {
          const owners = await this.module.subjectsToEcommerceModuleOrders.find(
            {
              params: {
                filters: {
                  and: [
                    {
                      column: "ecommerceModuleOrderId",
                      method: "eq",
                      value: work.orderId,
                    },
                  ],
                },
              },
            },
          );
          return (
            owners.length > 0 &&
            owners.every(
              (owner) =>
                owner.ecommerceModuleOrderId === work.orderId &&
                owner.subjectId === task.customerId,
            )
          );
        },
      );
      return;
    }
    if (work.state !== "delivered") {
      return;
    }
    // A checkout can hold the buyer lock while waiting for this task. Proceed
    // retries delivered orders after commit if that lock is already taken.
    if (
      !(await this.dependencies.repository.tryLockDeliverySubject(
        task.customerId,
      ))
    ) {
      return;
    }
    await this.delivered({
      order: { id: task.orderId },
      subjectToEcommerceModuleOrder: {
        subjectId: task.customerId,
        ecommerceModuleOrderId: task.orderId,
      },
    });
  }

  async delivered(props: ILifecycleProps | ILifecycleLookup) {
    await this.dependencies.repository.withOrderDelivery(
      {
        subjectId: props.subjectToEcommerceModuleOrder.subjectId,
        orderId: props.order.id,
      },
      async () => {
        await this.modules.ecommerce.order.lockForLifecycle({
          id: props.order.id,
        });
        const current = await this.freshLifecycleProps(props);
        if (!current || current.order.status !== "delivered") {
          return;
        }
        const work = await this.modules.ecommerce.order.work?.findByOrder(
          current.order.id,
        );
        if (work) {
          const task = await this.modules.crm.task.get(work);
          if (
            work.state !== "delivered" ||
            !work.paid ||
            !work.receiptFileId ||
            task.orderId !== current.order.id ||
            work.customerId !==
              current.subjectToEcommerceModuleOrder.subjectId ||
            task.customerId !== work.customerId ||
            task.status !== "closed" ||
            task.outcome !== "completed"
          ) {
            return;
          }
        }
        return this.applyDeliveredStatus(current);
      },
    );
  }

  private async applyDeliveredStatus(props: ILifecycleProps) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY not set");
    }

    const preservedRoles = await this.otherActiveOrderRoles({
      subjectId: props.subjectToEcommerceModuleOrder.subjectId,
      orderId: props.order.id,
      existingRolesIds: props.existingRolesIds ?? [],
    });

    const removeRolesIds = props.productsRolesIds?.filter(
      (productRoleId) =>
        productRoleId &&
        props.existingRolesIds?.includes(productRoleId) &&
        !preservedRoles.has(productRoleId),
    );

    if (removeRolesIds?.length) {
      for (const removeRoleId of removeRolesIds) {
        const rbacSubjectToRole = props.subjectsToRoles?.find(
          (rbacSubjectToRole) => rbacSubjectToRole.roleId === removeRoleId,
        );

        if (!rbacSubjectToRole) {
          continue;
        }

        await this.module.subjectsToRoles.deleteForOrderFulfillment({
          id: rbacSubjectToRole.id,
          subjectId: props.subjectToEcommerceModuleOrder.subjectId,
          orderId: props.order.id,
        });
      }
    }

    const recurring =
      !(await this.isInitialFree(props.extendedOrder)) &&
      props.extendedOrder.checkoutAttributesByCurrency.type === "subscription";
    await this.modules.ecommerce.order.update({
      id: props.extendedOrder.id,
      data: {
        ...props.extendedOrder,
        status:
          recurring && !props.order.subscriptionRevokedAt
            ? "expired"
            : "completed",
      },
    });

    return undefined;
  }

  async notifyOrderOwner(props: {
    extendedEcommerceModuleOrder: IExtendedEcommerceModuleOrder;
    status: IEcommerceModuleOrder["status"];
  }) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY not set");
    }

    const notificationModuleEcommerceNotificationTemplates =
      await this.modules.notification.template.find({
        params: {
          filters: {
            and: [
              {
                column: "variant",
                method: "ilike",
                value: "-ecommerce-order-status-changed-",
              },
              {
                column: "variant",
                method: "notIlike",
                value: "-admin",
              },
            ],
          },
        },
      });

    const subjectsToEcommerceModuleOrders =
      await this.module.subjectsToEcommerceModuleOrders.find({
        params: {
          filters: {
            and: [
              {
                column: "ecommerceModuleOrderId",
                method: "eq",
                value: props.extendedEcommerceModuleOrder.id,
              },
            ],
          },
        },
      });

    if (!subjectsToEcommerceModuleOrders?.length) {
      return;
    }

    const subjectsToIdentities = await this.module.subjectsToIdentities.find({
      params: {
        filters: {
          and: [
            {
              column: "subjectId",
              method: "inArray",
              value: subjectsToEcommerceModuleOrders.map(
                (item) => item.subjectId,
              ),
            },
          ],
        },
      },
    });

    if (!subjectsToIdentities?.length) {
      return;
    }

    const identities = await this.module.identity.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: subjectsToIdentities.map(
                (subjectToIdentity) => subjectToIdentity.identityId,
              ),
            },
          ],
        },
      },
    });

    if (!identities?.length) {
      return;
    }

    if (notificationModuleEcommerceNotificationTemplates?.length) {
      for (const notificationModuleEcommerceNotificationTemplate of notificationModuleEcommerceNotificationTemplates) {
        for (const subjectToEcommerceModuleOrder of subjectsToEcommerceModuleOrders) {
          const files: IFileStorageModuleFile[] = [];

          props.extendedEcommerceModuleOrder.ordersToFileStorageModuleFiles.forEach(
            (orderToFileStorageModuleFile) => {
              if (
                orderToFileStorageModuleFile.variant === "receipt-default" ||
                !orderToFileStorageModuleFile.fileStorageModuleFile
              ) {
                return;
              }

              files.push(orderToFileStorageModuleFile.fileStorageModuleFile);
            },
          );

          if (props.extendedEcommerceModuleOrder.ordersToProducts.length) {
            for (const orderToProduct of props.extendedEcommerceModuleOrder
              .ordersToProducts) {
              const attachmentFiles =
                orderToProduct.product.productsToFileStorageModuleFiles?.filter(
                  (productToFileStorageModuleFile) => {
                    return productToFileStorageModuleFile.variant.includes(
                      "attachment",
                    );
                  },
                );

              if (attachmentFiles?.length) {
                for (const attachmentFile of attachmentFiles) {
                  if (attachmentFile.fileStorageModuleFile) {
                    files.push(attachmentFile.fileStorageModuleFile);
                  }
                }
              }
            }
          }

          await api.notify({
            id: subjectToEcommerceModuleOrder.subjectId,
            data: {
              notification: {
                topic: {
                  slug: "information",
                },
                template: notificationModuleEcommerceNotificationTemplate,
                notification: {
                  data: {
                    ecommerce: {
                      order: props.extendedEcommerceModuleOrder,
                    },
                    comment: props.extendedEcommerceModuleOrder.comment,
                  },
                },
              },
              fileStorage: {
                files,
              },
            },
            options: {
              headers: {
                "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
              },
            },
          });
        }
      }
    }
  }

  protected async getAdminNotificationSubjectIds(): Promise<string[]> {
    const adminRoles = await this.module.role.find({
      params: {
        filters: {
          and: [
            {
              column: "slug",
              method: "eq",
              value: "admin",
            },
          ],
        },
      },
    });

    if (!adminRoles?.length) {
      return [];
    }

    const subjectsToRoles = await this.module.subjectsToRoles.find({
      params: {
        filters: {
          and: [
            {
              column: "roleId",
              method: "inArray",
              value: adminRoles.map((adminRole) => adminRole.id),
            },
          ],
        },
      },
    });

    if (!subjectsToRoles?.length) {
      return [];
    }

    return [...new Set(subjectsToRoles.map((item) => item.subjectId))];
  }

  async notifyAdmin(props: {
    extendedEcommerceModuleOrder: IExtendedEcommerceModuleOrder;
    status: IEcommerceModuleOrder["status"];
  }) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY not set");
    }

    const notificationModuleEcommerceNotificationTemplates =
      await this.modules.notification.template.find({
        params: {
          filters: {
            and: [
              {
                column: "variant",
                method: "ilike",
                value: "-ecommerce-order-status-changed-",
              },
              {
                column: "variant",
                method: "ilike",
                value: "-admin",
              },
            ],
          },
        },
      });

    const subjectIds = await this.getAdminNotificationSubjectIds();

    if (!subjectIds.length) {
      return;
    }

    const subjectsToIdentities = await this.module.subjectsToIdentities.find({
      params: {
        filters: {
          and: [
            {
              column: "subjectId",
              method: "inArray",
              value: subjectIds,
            },
          ],
        },
      },
    });

    if (!subjectsToIdentities?.length) {
      return;
    }

    const identities = await this.module.identity.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: subjectsToIdentities.map(
                (subjectToIdentity) => subjectToIdentity.identityId,
              ),
            },
          ],
        },
      },
    });

    if (!identities?.length) {
      return;
    }

    if (notificationModuleEcommerceNotificationTemplates?.length) {
      for (const notificationModuleEcommerceNotificationTemplate of notificationModuleEcommerceNotificationTemplates) {
        for (const subjectId of subjectIds) {
          const files: IFileStorageModuleFile[] = [];

          props.extendedEcommerceModuleOrder.ordersToFileStorageModuleFiles.forEach(
            (orderToFileStorageModuleFile) => {
              if (
                orderToFileStorageModuleFile.variant === "receipt-default" ||
                !orderToFileStorageModuleFile.fileStorageModuleFile
              ) {
                return;
              }

              files.push(orderToFileStorageModuleFile.fileStorageModuleFile);
            },
          );

          if (props.extendedEcommerceModuleOrder.ordersToProducts.length) {
            for (const orderToProduct of props.extendedEcommerceModuleOrder
              .ordersToProducts) {
              const attachmentFiles =
                orderToProduct.product.productsToFileStorageModuleFiles?.filter(
                  (productToFileStorageModuleFile) => {
                    return productToFileStorageModuleFile.variant.includes(
                      "attachment",
                    );
                  },
                );

              if (attachmentFiles?.length) {
                for (const attachmentFile of attachmentFiles) {
                  if (attachmentFile.fileStorageModuleFile) {
                    files.push(attachmentFile.fileStorageModuleFile);
                  }
                }
              }
            }
          }

          await api.notify({
            id: subjectId,
            data: {
              notification: {
                topic: {
                  slug: "information",
                },
                template: notificationModuleEcommerceNotificationTemplate,
                notification: {
                  data: {
                    ecommerce: {
                      order: props.extendedEcommerceModuleOrder,
                    },
                    comment: props.extendedEcommerceModuleOrder.comment,
                  },
                },
              },
              fileStorage: {
                files,
              },
            },
            options: {
              headers: {
                "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
              },
            },
          });
        }
      }
    }
  }

  private async freshLifecycleProps(
    props: ILifecycleProps | ILifecycleLookup,
  ): Promise<ILifecycleProps | undefined> {
    const ownership = await this.module.subjectsToEcommerceModuleOrders.find({
      params: {
        filters: {
          and: [
            {
              column: "subjectId",
              method: "eq",
              value: props.subjectToEcommerceModuleOrder.subjectId,
            },
            {
              column: "ecommerceModuleOrderId",
              method: "eq",
              value: props.order.id,
            },
          ],
        },
      },
    });
    if (
      !ownership.some(
        (link) =>
          link.subjectId === props.subjectToEcommerceModuleOrder.subjectId &&
          link.ecommerceModuleOrderId === props.order.id,
      )
    )
      return undefined;
    const extendedOrder = await this.getExtendedEcommerceModuleOrderById({
      id: props.order.id,
    });
    const subjectsToRoles = await this.module.subjectsToRoles.find({
      params: {
        filters: {
          and: [
            {
              column: "subjectId",
              method: "eq",
              value: props.subjectToEcommerceModuleOrder.subjectId,
            },
          ],
        },
      },
    });
    const productsRolesIds = await this.getProductsRolesIds({
      productIds: this.purchasedPrimaryLines(extendedOrder)
        .filter((line) => !line.parentLineId)
        .map((line) => line.productId),
    });
    return {
      ...props,
      order: extendedOrder,
      extendedOrder,
      subjectsToRoles,
      existingRolesIds: subjectsToRoles.map((grant) => grant.roleId),
      productsRolesIds,
    };
  }

  async getProductsRolesIds(props: {
    productIds: string[];
  }): Promise<string[]> {
    if (!props.productIds.length) {
      return [];
    }

    const rolesToProducts =
      await this.module.role.module.rolesToEcommerceModuleProducts.find({
        params: {
          filters: {
            and: [
              {
                column: "ecommerceModuleProductId",
                method: "inArray",
                value: props.productIds,
              },
            ],
          },
        },
      });

    return Array.from(
      new Set(
        (rolesToProducts ?? [])
          .map((item) => item.roleId)
          .filter((roleId): roleId is string => Boolean(roleId)),
      ),
    );
  }

  private async otherActiveOrderRoles(props: {
    subjectId: string;
    orderId: string;
    existingRolesIds: string[];
  }): Promise<Set<string>> {
    if (!props.existingRolesIds.length) return new Set();
    const owned = await this.module.subjectsToEcommerceModuleOrders.find({
      params: {
        filters: {
          and: [{ column: "subjectId", method: "eq", value: props.subjectId }],
        },
      },
    });
    const ids = Array.from(
      new Set(
        owned
          .filter(
            (link) =>
              link.subjectId === props.subjectId &&
              link.ecommerceModuleOrderId !== props.orderId,
          )
          .map((link) => link.ecommerceModuleOrderId),
      ),
    );
    if (!ids.length) return new Set();
    const now = Date.now();
    const otherOrders = await this.modules.ecommerce.order.find({
      params: {
        filters: {
          and: [
            { column: "id", method: "inArray", value: ids },
            {
              column: "status",
              method: "inArray",
              value: ["delivering", "requested_cancelation"],
            },
            {
              column: "subscriptionPeriodEndsAt",
              method: "gt",
              value: new Date(now),
            },
          ],
        },
      },
    });
    const activeIds = otherOrders
      .filter(
        (order) =>
          ids.includes(order.id) &&
          order.type === "history" &&
          ["delivering", "requested_cancelation"].includes(order.status) &&
          !order.subscriptionRevokedAt &&
          order.subscriptionPeriodInvoiceId &&
          order.subscriptionPeriodStartsAt &&
          new Date(order.subscriptionPeriodStartsAt).getTime() <= now &&
          order.subscriptionPeriodEndsAt &&
          new Date(order.subscriptionPeriodEndsAt).getTime() > now,
      )
      .map((order) => order.id);
    if (!activeIds.length) return new Set();
    const lines = await this.modules.ecommerce.ordersToProducts.find({
      params: {
        filters: {
          and: [{ column: "orderId", method: "inArray", value: activeIds }],
        },
      },
    });
    const roles = new Set<string>();
    for (const id of activeIds) {
      const productIds = lines
        .filter((line) => line.orderId === id && !line.parentLineId)
        .map((line) => line.productId);
      const required = await this.getProductsRolesIds({ productIds });
      if (
        required.length &&
        required.every((roleId) => props.existingRolesIds.includes(roleId))
      )
        required.forEach((roleId) => roles.add(roleId));
    }
    return roles;
  }

  async getExtendedEcommerceModuleOrderById(props: {
    id: IEcommerceModuleOrder["id"];
  }): Promise<IExtendedEcommerceModuleOrder> {
    const extended = await this.modules.ecommerce.order.findByIdExtended({
      id: props.id,
    });

    if (!extended) {
      throw new Error("Not found error. 'extendedOrder' not found.");
    }

    return extended as IExtendedEcommerceModuleOrder;
  }
}
