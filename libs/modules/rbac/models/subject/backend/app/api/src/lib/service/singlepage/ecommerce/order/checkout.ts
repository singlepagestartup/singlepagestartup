import { walletCheckoutVariant } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/sdk/model";
import { STORE_TEST_ORDER_VARIANT } from "@sps/ecommerce/models/order/sdk/model";
import type { SubjectServiceDependencies } from "../../index";
import { Service as CheckoutClaim } from "../../../startup/ecommerce/order/checkout-claim";
import type { Repository } from "../../../../repository";
import {
  NEXT_PUBLIC_API_SERVICE_URL,
  RBAC_SECRET_KEY,
} from "@sps/shared-utils";
import { api as ecommerceModuleOrderApi } from "@sps/ecommerce/models/order/sdk/server";
import type { IModel as IInvoice } from "@sps/billing/models/invoice/sdk/model";
import { type IModel as IBillingModulePaymentIntent } from "@sps/billing/models/payment-intent/sdk/model";
import { api as subjectPaymentApi } from "@sps/rbac/models/subject/sdk/server";
import { orderPaymentIntentsRoute } from "@sps/rbac/models/subject/sdk/model";
import type { ICheckoutOrderSelection } from "@sps/rbac/models/subject/sdk/model";
import { api as broadcastModuleChannelApi } from "@sps/broadcast/models/channel/sdk/server";
import {
  addMoney,
  assertSingleUnitPerOrder,
  parseExactMonetaryAmount,
  moneyFromMinorUnits,
  moneyMinorUnits,
  providerMinorUnits,
} from "@sps/backend-utils";
import { isSupportedOrderInterval } from "@sps/ecommerce/models/order/backend/app/api/src/lib/service/singlepage/find-by-id/checkout-attributes";
import type {
  IOfferQuote,
  IOfferQuoteInput,
} from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import type { IReservationLine } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/app/api/src/lib/service/singlepage/reservation";
import type { IOrderWorkInvoiceCheckout } from "@sps/ecommerce/models/order/sdk/model";
import type { IModel as IOrderLine } from "@sps/ecommerce/relations/orders-to-products/sdk/model";

import { DepositWallets } from "../../billing/accounts/deposits";

export const ACTIVE_SUBSCRIPTION_ORDER_STATUSES = [
  "paying",
  "paid",
  "approving",
  "packaging",
  "delivering",
  "delivered",
];

export type IExecuteProps = { depositWalletId?: string } & (
  | {
      id: string;
      email?: string;
      provider: string;
      account?: string | null;
      comment?: string;
      billingModule?: {
        currency?: {
          id?: string;
        };
      };
      ecommerceModule: {
        orders: ICheckoutOrderSelection[];
      };
    }
  | {
      id: string;
      account?: string | null;
      provider: "telegram-star";
      comment?: string;
      billingModule?: {
        currency?: {
          id?: string;
        };
      };
      ecommerceModule: {
        orders: ICheckoutOrderSelection[];
      };
    }
);

export interface IConstructorProps {
  module: Pick<
    SubjectServiceDependencies["module"],
    "subjectsToEcommerceModuleOrders" | "subjectsToBillingModuleWallets"
  >;
  modules: Pick<SubjectServiceDependencies["modules"], "billing" | "ecommerce">;
  repository: Pick<Repository, "withSubjectLock">;
  settledOrderIds: (props: { orderIds: string[] }) => Promise<Set<string>>;
  assertPaymentStage: (customerId: string, orderId: string) => Promise<void>;
  findById: ({ id }: { id: string }) => Promise<any>;
}

export class Service {
  get module() {
    return this.dependencies.module;
  }

  get modules() {
    return this.dependencies.modules;
  }

  constructor(private readonly dependencies: IConstructorProps) {}

  async execute(
    props: IExecuteProps,
    internal?: {
      deferProviderCheckout?: boolean;
      manualSubscriptionPeriod?: boolean;
      providerContractPaymentIntentId?: string;
    },
  ) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY is required");
    }
    const rbacSecretKey = RBAC_SECRET_KEY;

    const entity = await this.dependencies.findById({
      id: props.id,
    });

    if (!entity) {
      throw new Error("Not Found error. No entity found");
    }

    const requestedOrders = props.ecommerceModule.orders;
    const guardedSelection = requestedOrders.some(
      (order) => order.lineIds !== undefined,
    );
    const ecommerceModuleOrders = await this.modules.ecommerce.order.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: requestedOrders.map((order) => order.id),
            },
          ],
        },
      },
    });

    if (!ecommerceModuleOrders?.length) {
      throw new Error("Not Found error. No ecommerce module orders found");
    }
    if (
      ecommerceModuleOrders.some(
        (order) => order.variant === STORE_TEST_ORDER_VARIANT,
      )
    ) {
      throw new Error("Validation error. Store tests cannot be paid as orders");
    }
    if (
      guardedSelection &&
      (requestedOrders.length !== ecommerceModuleOrders.length ||
        requestedOrders.some(
          (request) =>
            !ecommerceModuleOrders.some((order) => order.id === request.id),
        ))
    ) {
      throw new Error("Conflict error. The selected cart orders changed");
    }

    const ordersToProducts = await this.modules.ecommerce.ordersToProducts.find(
      {
        params: {
          filters: {
            and: [
              {
                column: "orderId",
                method: "inArray",
                value: ecommerceModuleOrders.map((order) => order.id),
              },
            ],
          },
        },
      },
    );

    if (!ordersToProducts?.length) {
      throw new Error("Not Found error. No orders to products found");
    }
    if (guardedSelection) {
      for (const order of requestedOrders) {
        const primaryIds = ordersToProducts
          .filter((line) => line.orderId === order.id && !line.parentLineId)
          .map((line) => line.id);
        if (
          !order.lineIds?.length ||
          new Set(order.lineIds).size !== primaryIds.length ||
          order.lineIds.length !== primaryIds.length ||
          order.lineIds.some((lineId) => !primaryIds.includes(lineId))
        ) {
          throw new Error("Conflict error. The selected cart items changed");
        }
      }
    }
    if (
      ecommerceModuleOrders.some(
        (order) =>
          !ordersToProducts.some(
            (line) => line.orderId === order.id && line.productId,
          ),
      )
    ) {
      throw new Error(
        "Validation error. Every checkout order must have products",
      );
    }
    await Promise.all(
      ecommerceModuleOrders.map((order) =>
        this.dependencies.assertPaymentStage(props.id, order.id),
      ),
    );
    const existingPaymentLinks =
      await this.modules.ecommerce.order.ordersToBillingModulePaymentIntents.find(
        {
          params: {
            filters: {
              and: [
                {
                  column: "variant",
                  method: "ne",
                  value: walletCheckoutVariant,
                },
                {
                  column: "orderId",
                  method: "inArray",
                  value: ecommerceModuleOrders.map((order) => order.id),
                },
              ],
            },
          },
        },
      );
    if (existingPaymentLinks.length) {
      const existing = await new CheckoutClaim({
        repository: this.dependencies.repository,
        module: this.module,
        modules: this.modules,
        settledOrderIds: this.dependencies.settledOrderIds,
      }).execute({
        subjectId: props.id,
        orderIds: ecommerceModuleOrders.map((order) => order.id),
        resumeExisting: true,
        comment: props.comment,
        ...(guardedSelection ? { expectedLines: ordersToProducts } : {}),
      });
      if (existing.invoices) {
        const depositWallets = props.depositWalletId
          ? await this.modules.ecommerce.order.ordersToBillingModulePaymentIntents.walletsByAllocation(
              existingPaymentLinks.map((link) => link.id),
            )
          : new Map<string, string>();
        if (
          props.depositWalletId &&
          existingPaymentLinks.some(
            (link) =>
              depositWallets.has(link.id) &&
              depositWallets.get(link.id) !== props.depositWalletId &&
              link.reservationStatus !== "released",
          )
        ) {
          throw new Error(
            "Conflict error. This payment already has a different deposit wallet",
          );
        }
        if (existing.preparedPaymentIntentIds?.length) {
          await this.validateOrderProductQuantities(ordersToProducts);
        }
        const trustedIntent =
          await this.modules.ecommerce.order.paymentIntent.findById({
            id: existingPaymentLinks[0].billingModulePaymentIntentId,
          });
        await this.registerCheckoutObservers({
          orderIds: ecommerceModuleOrders.map((order) => order.id),
          subjectId: props.id,
          provider:
            existing.invoices[0]?.provider ||
            trustedIntent?.checkoutProvider ||
            props.provider,
        });
        if (
          !internal?.deferProviderCheckout &&
          !trustedIntent?.checkoutMetadata?.providerContractPaymentIntentId
        ) {
          await this.resumePreparedCheckout(
            existing.preparedPaymentIntentIds ?? [],
          );
        }
        if (existing.preparedPaymentIntentIds?.length) {
          return this.existingAttemptInvoices(
            existing.preparedPaymentIntentIds,
            existing.invoices,
          );
        }
        return { billingModule: { invoices: existing.invoices } };
      }
    }

    const ecommerceModuleProducts =
      await this.validateOrderProductQuantities(ordersToProducts);
    const invoiceCheckouts = new Map<string, IOrderWorkInvoiceCheckout>();
    for (const order of ecommerceModuleOrders) {
      const lines = ordersToProducts.filter(
        (line) => line.orderId === order.id,
      );
      const invoiceCheckout =
        await this.modules.ecommerce.order.work?.invoiceCheckout?.({
          orderId: order.id,
          customerId: props.id,
          lines,
        });
      if (invoiceCheckout) {
        invoiceCheckouts.set(order.id, invoiceCheckout);
      }
    }
    const hasUnselectedOffer = ecommerceModuleOrders.some(
      (order) =>
        !invoiceCheckouts.has(order.id) &&
        order.type === "cart" &&
        order.status === "new" &&
        !order.subscriptionSourceOrderId &&
        ordersToProducts.some(
          (line) => line.orderId === order.id && !line.offerId,
        ),
    );
    if (hasUnselectedOffer) {
      throw new Error(
        "Conflict error. Select and save a store offer in the cart before payment",
      );
    }

    const ecommerceModuleProductsToAttributes =
      await this.modules.ecommerce.productsToAttributes.find({
        params: {
          filters: {
            and: [
              {
                column: "productId",
                method: "inArray",
                value: ecommerceModuleProducts.map(
                  (ecommerceModuleProduct) => ecommerceModuleProduct.id,
                ),
              },
            ],
          },
        },
      });

    const offerBacked = ordersToProducts.every(
      (line) => line.offerId || invoiceCheckouts.has(line.orderId),
    );
    if (!ecommerceModuleProductsToAttributes?.length && !offerBacked) {
      throw new Error(
        "Not Found error. No ecommerce module products to attributes found",
      );
    }

    const ecommerceModuleAttributesKeysToAttributes =
      await this.modules.ecommerce.attributeKeysToAttributes.find({
        params: {
          filters: {
            and: [
              {
                column: "attributeId",
                method: "inArray",
                value: ecommerceModuleProductsToAttributes.map(
                  (ecommerceModuleProductToAttribute) =>
                    ecommerceModuleProductToAttribute.attributeId,
                ),
              },
            ],
          },
        },
      });

    if (!ecommerceModuleAttributesKeysToAttributes?.length && !offerBacked) {
      throw new Error(
        "Not Found error. No ecommerce module attributes keys to attributes found",
      );
    }

    const ecommerceModuleAttributesKeys =
      await this.modules.ecommerce.attributeKey.find({
        params: {
          filters: {
            and: [
              {
                column: "id",
                method: "inArray",
                value: ecommerceModuleAttributesKeysToAttributes.map(
                  (ecommerceModuleAttributesKeysToAttribute) =>
                    ecommerceModuleAttributesKeysToAttribute.attributeKeyId,
                ),
              },
            ],
          },
        },
      });

    if (!ecommerceModuleAttributesKeysToAttributes?.length && !offerBacked) {
      throw new Error(
        "Not Found error. No ecommerce module attributes keys to attributes found",
      );
    }

    if (!ecommerceModuleAttributesKeys?.length && !offerBacked) {
      throw new Error(
        "Not Found error. No ecommerce module attributes keys found",
      );
    }

    const ecommerceModuleAttributes =
      await this.modules.ecommerce.attribute.find({
        params: {
          filters: {
            and: [
              {
                column: "id",
                method: "inArray",
                value: ecommerceModuleProductsToAttributes.map(
                  (ecommerceModuleProductToAttribute) =>
                    ecommerceModuleProductToAttribute.attributeId,
                ),
              },
            ],
          },
        },
      });

    if (!ecommerceModuleAttributes?.length && !offerBacked) {
      throw new Error("Not Found error. No ecommerce module attributes found");
    }

    const ecommerceModuleAttributesToBillingModuleCurrencies =
      await this.modules.ecommerce.attributesToBillingModuleCurrencies.find({
        params: {
          filters: {
            and: [
              {
                column: "attributeId",
                method: "inArray",
                value: ecommerceModuleAttributes.map(
                  (ecommerceModuleAttribute) => ecommerceModuleAttribute.id,
                ),
              },
            ],
          },
        },
      });

    const billingModuleCurrencies = await this.modules.billing.currency.find(
      {},
    );

    const metadata:
      | {
          ecommerceModule: any;
          email: string;
          comment: string;
        }
      | {
          ecommerceModule: any;
          account: string;
          comment: string;
        } = {
      ecommerceModule: {
        orders: ecommerceModuleOrders.map((ecommerceModuleOrder) => {
          return {
            ...ecommerceModuleOrder,
            ordersToProducts: ordersToProducts
              .filter((orderToProduct) => {
                return orderToProduct.orderId === ecommerceModuleOrder.id;
              })
              .map((orderToProduct) => {
                return {
                  ...orderToProduct,
                  products: ecommerceModuleProducts
                    ?.filter((ecommerceModuleProduct) => {
                      return (
                        ecommerceModuleProduct.id === orderToProduct.productId
                      );
                    })
                    ?.map((ecommerceModuleProduct) => {
                      return {
                        ...ecommerceModuleProduct,
                        productsToAttributes:
                          ecommerceModuleProductsToAttributes
                            .filter((ecommerceModuleProductToAttribute) => {
                              return (
                                ecommerceModuleProductToAttribute.productId ===
                                ecommerceModuleProduct.id
                              );
                            })
                            .map((ecommerceModuleProductToAttribute) => {
                              return {
                                ...ecommerceModuleProductToAttribute,
                                attributes: ecommerceModuleAttributes
                                  .filter((ecommerceModuleAttribute) => {
                                    return (
                                      ecommerceModuleAttribute.id ===
                                      ecommerceModuleProductToAttribute.attributeId
                                    );
                                  })
                                  .map((ecommerceModuleAttribute) => {
                                    return {
                                      ...ecommerceModuleAttribute,
                                      attributesKeysToAttributes:
                                        ecommerceModuleAttributesKeysToAttributes
                                          .filter(
                                            (
                                              ecommerceModuleAttributesKeysToAttribute,
                                            ) => {
                                              return (
                                                ecommerceModuleAttributesKeysToAttribute.attributeId ===
                                                ecommerceModuleProductToAttribute.attributeId
                                              );
                                            },
                                          )
                                          .map(
                                            (
                                              ecommerceModuleAttributesKeysToAttribute,
                                            ) => {
                                              return {
                                                ...ecommerceModuleAttributesKeysToAttribute,
                                                attributeKey:
                                                  ecommerceModuleAttributesKeys.find(
                                                    (
                                                      ecommerceModuleAttributesKey,
                                                    ) => {
                                                      return (
                                                        ecommerceModuleAttributesKey.id ===
                                                        ecommerceModuleAttributesKeysToAttribute.attributeKeyId
                                                      );
                                                    },
                                                  ),
                                              };
                                            },
                                          ),
                                      attributesToBillingModuleCurrencies:
                                        ecommerceModuleAttributesToBillingModuleCurrencies
                                          ?.filter(
                                            (
                                              ecommerceModuleAttributeToBillingModuleCurrency,
                                            ) => {
                                              return (
                                                ecommerceModuleAttributeToBillingModuleCurrency.attributeId ===
                                                ecommerceModuleAttribute.id
                                              );
                                            },
                                          )
                                          .map(
                                            (
                                              ecommerceModuleAttributeToBillingModuleCurrency,
                                            ) => {
                                              return {
                                                ...ecommerceModuleAttributeToBillingModuleCurrency,
                                                billingModuleCurrency:
                                                  billingModuleCurrencies?.find(
                                                    (billingModuleCurrency) =>
                                                      billingModuleCurrency.id ===
                                                      ecommerceModuleAttributeToBillingModuleCurrency.billingModuleCurrencyId,
                                                  ),
                                              };
                                            },
                                          ),
                                    };
                                  }),
                              };
                            }),
                      };
                    }),
                };
              }),
          };
        }),
      },
      account: props.account || "",
      email: props["email"],
      comment: props.comment || "",
    };

    const ordersToBillingModuleCurrencies =
      await this.modules.ecommerce.ordersToBillingModuleCurrencies.find({
        params: {
          filters: {
            and: [
              {
                column: "orderId",
                method: "inArray",
                value: ecommerceModuleOrders.map((order) => order.id),
              },
            ],
          },
        },
      });

    if (!ordersToBillingModuleCurrencies?.length) {
      throw new Error(
        "Not Found error. No orders to billing module currencies found",
      );
    }

    const checkoutAttributesByOrderId = new Map<
      string,
      {
        amount: number;
        type: string;
        interval?: string;
      }
    >();
    const orderQuotes = new Map<
      string,
      { input: IOfferQuoteInput; quote: IOfferQuote }
    >();
    const separatePeriodOrderIds = new Set<string>();
    const offerSelections: {
      order: (typeof ecommerceModuleOrders)[number];
      main: (typeof ordersToProducts)[number];
      input: IOfferQuoteInput;
    }[] = [];
    for (const order of ecommerceModuleOrders) {
      const lines = ordersToProducts.filter(
        (line) => line.orderId === order.id,
      );
      if (!lines.length) {
        throw new Error(
          "Validation error. Every checkout order must have products",
        );
      }
      const currencyLinks = ordersToBillingModuleCurrencies.filter(
        (link) => link.orderId === order.id,
      );
      if (
        currencyLinks.length !== 1 ||
        !currencyLinks[0].billingModuleCurrencyId
      ) {
        throw new Error(
          "Validation error. Checkout order must have one currency",
        );
      }
      const primary = lines.filter((line) => !line.parentLineId);
      const invoiceCheckout = invoiceCheckouts.get(order.id);
      if (invoiceCheckout) {
        const product = ecommerceModuleProducts.find(
          (entry) => entry.id === primary[0]?.productId,
        );
        if (
          ecommerceModuleOrders.length !== 1 ||
          primary.length !== 1 ||
          product?.type !== "one_off" ||
          order.subscriptionSourceOrderId
        ) {
          throw new Error(
            "Conflict error. A service invoice must be paid for its own order",
          );
        }
        if (product.singleUnitPerOrder) {
          const primaryCharges = invoiceCheckout.purchaseQuote?.charges.filter(
            (charge) => charge.role === "product",
          );
          if (
            primaryCharges?.length !== 1 ||
            primaryCharges[0].offerId !== primary[0].offerId ||
            primaryCharges[0].productId !== product.id
          ) {
            throw new Error(
              "Conflict error. Accept a result with a current order quote before checkout",
            );
          }
          assertSingleUnitPerOrder(product, primaryCharges[0].quantity);
        }
        const { price, currencyId } = invoiceCheckout.checkout;
        const currency = billingModuleCurrencies.find(
          (entry) => entry.id === currencyId,
        );
        if (!currency) {
          throw new Error(
            "Not Found error. The invoice currency is unavailable",
          );
        }
        providerMinorUnits(
          price,
          this.modules.ecommerce.order.paymentIntent.paymentProviderPrecision(
            props.provider,
            currency,
          ),
        );
        checkoutAttributesByOrderId.set(order.id, {
          amount: parseExactMonetaryAmount(price),
          type: "one_off",
        });
        continue;
      }
      if (!primary.some((line) => line.offerId)) {
        const attributes =
          await this.modules.ecommerce.order.findByIdCheckoutAttributesByCurrency(
            {
              id: order.id,
              billingModuleCurrencyId: currencyLinks[0].billingModuleCurrencyId,
            },
          );
        checkoutAttributesByOrderId.set(order.id, attributes);
        continue;
      }
      if (
        primary.length !== 1 ||
        !primary[0].offerId ||
        lines.some((line) => !line.offerId)
      ) {
        throw new Error(
          "Validation error. An offer order must contain one primary item and its services",
        );
      }
      const main = primary[0];
      offerSelections.push({
        order,
        main,
        input: {
          offerId: main.offerId!,
          quantity: main.quantity,
          currencyId: currencyLinks[0].billingModuleCurrencyId,
          lineId: main.id,
          destination: main.destination,
          services: lines
            .filter((line) => line.parentLineId === main.id)
            .map((line) => ({
              offerId: line.offerId!,
              quantity: line.quantity,
              lineId: line.id,
            })),
        },
      });
    }
    const fulfilledLineIds: string[] = [];
    for (const { order } of offerSelections) {
      if (order.subscriptionSourceOrderId) {
        const fulfillment =
          await this.modules.ecommerce.order.fulfillmentQuoteOptions({
            id: order.id,
          });
        fulfilledLineIds.push(...fulfillment.fulfilledLineIds);
      }
    }
    const quoteOptions = fulfilledLineIds.length
      ? { fulfilledLineIds }
      : undefined;
    let previews: IOfferQuote[] = [];
    if (offerSelections.length) {
      const inputs = offerSelections.map((selection) => selection.input);
      if (quoteOptions) {
        previews = await this.modules.ecommerce.storesToProducts.quoteMany(
          inputs,
          quoteOptions,
        );
      } else {
        previews =
          await this.modules.ecommerce.storesToProducts.quoteMany(inputs);
      }
    }
    if (previews.length !== offerSelections.length) {
      throw new Error(
        "Configuration error. Checkout quote batch is incomplete",
      );
    }
    const intervalKeyIds = new Set(
      ecommerceModuleAttributesKeys
        .filter((key) => key.type === "interval")
        .map((key) => key.id),
    );
    for (const [index, selection] of offerSelections.entries()) {
      const { order, main, input } = selection;
      const quote = previews[index];
      if (quote.amount === null || quote.issues.length) {
        throw new Error(
          `Conflict error. Checkout quote is unavailable: ${JSON.stringify(quote.issues)}`,
        );
      }
      const lines = ordersToProducts.filter(
        (line) => line.orderId === order.id,
      );
      if (
        quote.charges.some(
          (charge) =>
            !lines.some(
              (line) =>
                line.offerId === charge.offerId &&
                line.quantity === charge.quantity &&
                (charge.role === "product"
                  ? !line.parentLineId
                  : line.parentLineId === main.id),
            ),
        )
      ) {
        throw new Error(
          "Conflict error. Save the current cart service selection before payment",
        );
      }
      if (main.quoteVersion && main.quoteVersion !== quote.version) {
        throw new Error(
          `Conflict error. Checkout price changed: ${JSON.stringify({ orderId: order.id, lineId: main.id, amount: quote.amount, currencyId: quote.currencyId, charges: quote.charges, version: quote.version, expiresAt: quote.expiresAt })}`,
        );
      }
      const currency = billingModuleCurrencies.find(
        (entry) => entry.id === input.currencyId,
      );
      if (!currency) {
        throw new Error("Not Found error. Checkout currency is unavailable");
      }
      providerMinorUnits(
        quote.amount,
        this.modules.ecommerce.order.paymentIntent.paymentProviderPrecision(
          props.provider,
          currency,
        ),
      );
      const primaryProduct = ecommerceModuleProducts.find(
        (product) => product.id === main.productId,
      );
      const type = order.subscriptionSourceOrderId
        ? "subscription"
        : primaryProduct?.type;
      if (type !== "one_off" && type !== "subscription") {
        throw new Error(
          "Validation error. Checkout product has unsupported payment terms",
        );
      }
      let interval: string | undefined;
      if (type === "subscription") {
        const intervalValues = new Set<string>();
        for (const link of ecommerceModuleProductsToAttributes.filter(
          (row) => row.productId === main.productId,
        )) {
          const isInterval = ecommerceModuleAttributesKeysToAttributes.some(
            (row) =>
              row.attributeId === link.attributeId &&
              intervalKeyIds.has(row.attributeKeyId),
          );
          if (isInterval) {
            const value = ecommerceModuleAttributes.find(
              (row) => row.id === link.attributeId,
            );
            const term = value?.string?.en ?? value?.string?.ru;
            if (term) {
              intervalValues.add(term);
            }
          }
        }
        interval = order.subscriptionSourceInterval ?? [...intervalValues][0];
        if (
          !interval ||
          (!order.subscriptionSourceInterval && intervalValues.size !== 1) ||
          !isSupportedOrderInterval(interval)
        ) {
          throw new Error(
            "Validation error. Subscription interval is missing or unsupported",
          );
        }
      }
      checkoutAttributesByOrderId.set(order.id, {
        amount: parseExactMonetaryAmount(quote.amount),
        type,
        interval,
      });
      if (
        type === "subscription" &&
        !this.modules.ecommerce.order.paymentIntent.schedulesSubscriptionPayments(
          {
            provider: props.provider,
          },
        ) &&
        (primaryProduct?.kind === "physical" ||
          quote.charges.some(
            (charge) =>
              charge.stockQuantity !== null || charge.recurrence === "first",
          ) ||
          order.subscriptionSourceOrderId)
      ) {
        separatePeriodOrderIds.add(order.id);
      }
      orderQuotes.set(order.id, { input, quote });
    }
    const pendingReservations = new Map<string, IReservationLine[]>();
    const checkoutStoreIds = [
      ...new Set(
        [
          ...[...orderQuotes.values()].map(({ quote }) => quote),
          ...[...invoiceCheckouts.values()].flatMap(({ purchaseQuote }) =>
            purchaseQuote ? [purchaseQuote] : [],
          ),
        ].flatMap((quote) =>
          quote.charges.flatMap((charge) => [
            charge.storeId,
            charge.providerStoreId,
          ]),
        ),
      ),
    ];
    const checkoutStores = checkoutStoreIds.length
      ? await this.modules.ecommerce.store.find({
          params: {
            filters: {
              and: [
                { column: "id", method: "inArray", value: checkoutStoreIds },
              ],
            },
          },
        })
      : [];
    const storeTitle = (id: string) => {
      const store = checkoutStores.find((entry) => entry.id === id);
      return store?.title?.en ?? store?.title?.ru ?? store?.adminTitle ?? id;
    };
    const createPaymentLinks = async (
      orderId: string,
      paymentIntentId: string,
    ) => {
      const selected = orderQuotes.get(orderId);
      const invoiceCheckout = invoiceCheckouts.get(orderId);
      const quote = invoiceCheckout?.purchaseQuote ?? selected?.quote;
      if (!quote) {
        await this.modules.ecommerce.order.ordersToBillingModulePaymentIntents.create(
          {
            data: { orderId, billingModulePaymentIntentId: paymentIntentId },
          },
        );
        return;
      }
      const lines = ordersToProducts.filter((line) => line.orderId === orderId);
      const currencyId =
        invoiceCheckout?.checkout.currencyId ?? selected!.input.currencyId;
      const orderAmount =
        invoiceCheckout?.checkout.price ?? selected!.quote.amount!;
      const quoteExpiresAt = invoiceCheckout
        ? new Date(Date.now() + 5 * 60_000).toISOString()
        : selected!.quote.expiresAt;
      let depositWalletId: string | undefined;
      if (selected?.quote.walletDeposit) {
        if (
          !this.modules.ecommerce.order.paymentIntent.isWalletDepositPaymentProvider(
            props.provider,
          ) ||
          (props.provider === "dummy" &&
            !this.modules.ecommerce.order.paymentIntent.isProviderAllowed({
              provider: props.provider,
            }))
        ) {
          throw new Error(
            "Validation error. Selected payment provider is unavailable for wallet deposits",
          );
        }
        if (
          quote.charges.length !== 1 ||
          quote.charges[0].role !== "product" ||
          checkoutAttributesByOrderId.get(orderId)?.type !== "one_off"
        ) {
          throw new Error(
            "Configuration error. A wallet deposit must have one external payment charge",
          );
        }
        depositWalletId = await new DepositWallets(
          this.module.subjectsToBillingModuleWallets,
          this.modules.billing,
          this.modules.ecommerce.storesToBillingModuleWallets,
        ).select(props.id, selected.quote, props.depositWalletId);
      }
      const reservations: IReservationLine[] = quote.charges.map((charge) => {
        const line =
          lines.find((entry) => entry.id === charge.lineId) ??
          lines.find(
            (entry) =>
              entry.offerId === charge.offerId &&
              (charge.role === "product"
                ? !entry.parentLineId
                : Boolean(entry.parentLineId)),
          );
        if (!line) {
          throw new Error(
            "Validation error. Quoted charge has no selected order line",
          );
        }
        const product = ecommerceModuleProducts.find(
          (entry) => entry.id === charge.productId,
        );
        const title =
          product?.title?.en ??
          product?.title?.ru ??
          product?.adminTitle ??
          charge.productId;
        const { lineId, ...acceptedCharge } = charge;
        return {
          orderId,
          orderLineId: line.id,
          offerId: charge.offerId,
          quantity: charge.quantity,
          ...(depositWalletId &&
            charge.role === "product" && { depositWalletId }),
          snapshot: {
            version: 1,
            currencyId,
            amount: charge.amount,
            orderAmount,
            purchaseType: checkoutAttributesByOrderId.get(orderId)!.type as
              "one_off" | "subscription",
            interval: checkoutAttributesByOrderId.get(orderId)!.interval,
            parentLineId: line.parentLineId ?? null,
            quoteVersion: invoiceCheckout
              ? `result:${invoiceCheckout.checkout.fileId}`
              : quote.version,
            quoteExpiresAt,
            charge: {
              ...acceptedCharge,
              title,
              storeTitle: storeTitle(charge.storeId),
              providerStoreTitle: storeTitle(charge.providerStoreId),
            },
            destination: quote.destination ?? selected?.input.destination ?? {},
          },
        };
      });
      pendingReservations.set(paymentIntentId, [
        ...(pendingReservations.get(paymentIntentId) ?? []),
        ...reservations,
      ]);
      const metadataOrder = metadata.ecommerceModule.orders.find(
        (entry: { id: string }) => entry.id === orderId,
      );
      if (metadataOrder) {
        metadataOrder.purchaseCharges = reservations.map((entry) => ({
          title: entry.snapshot.charge.title,
          amount: entry.snapshot.amount,
          quantity: entry.quantity,
          role: entry.snapshot.charge.role,
        }));
      }
    };
    const billingModulePaymentIntents: {
      orderIds: string[];
      managedWork?: boolean;
      billingModulePaymentIntent: IBillingModulePaymentIntent;
      billingModuleCurrencyId: string;
      checkoutAttributesByCurrency: {
        type: string;
        interval?: string;
      };
    }[] = [];
    // Claim and prepare locally so a pre-provider failure rolls back the cart.
    const claim = await this.dependencies.repository.withSubjectLock(
      { subjectId: props.id },
      async () => {
        const claim = await new CheckoutClaim({
          repository: this.dependencies.repository,
          module: this.module,
          modules: this.modules,
          settledOrderIds: this.dependencies.settledOrderIds,
        }).execute({
          subjectId: props.id,
          orderIds: ecommerceModuleOrders.map((order) => order.id),
          comment: props.comment,
          resumeExisting: true,
          expectedLines: ordersToProducts,
          expectedCurrencies: ordersToBillingModuleCurrencies,
        });
        if (claim.invoices) {
          return claim;
        }
        if (
          ordersToProducts.some(
            (line) => !line.parentLineId && line.quantity !== 1,
          )
        ) {
          await this.validateOrderProductQuantities(ordersToProducts);
        }
        if (orderQuotes.size) {
          await this.modules.ecommerce.order.ordersToBillingModulePaymentIntents.lockOffers(
            {
              offerIds: [...orderQuotes.values()].flatMap(({ quote }) =>
                quote.charges.map((charge) => charge.offerId),
              ),
            },
          );
          const selections = [...orderQuotes.entries()];
          const refreshed =
            await this.modules.ecommerce.storesToProducts.quotesUnderLock(
              selections.map(([, selected]) => selected.input),
              selections.map(([, selected]) => selected.quote),
              quoteOptions,
            );
          if (refreshed.length !== selections.length) {
            throw new Error(
              "Configuration error. Locked checkout quote batch is incomplete",
            );
          }
          for (const [index, [orderId, selected]] of selections.entries()) {
            const fresh = refreshed[index];
            if (
              fresh.amount === null ||
              fresh.issues.length ||
              fresh.version !== selected.quote.version
            ) {
              throw new Error(
                `Conflict error. Checkout quote changed: ${JSON.stringify({ orderId, amount: fresh.amount, currencyId: fresh.currencyId, issues: fresh.issues, version: fresh.version, expiresAt: fresh.expiresAt })}`,
              );
            }
            selected.quote = fresh;
          }
        }

        for (const order of ecommerceModuleOrders) {
          const checkoutOrderProductIds = new Set(
            ordersToProducts
              .filter((orderToProduct) => {
                return (
                  orderToProduct.orderId === order["id"] &&
                  !orderToProduct.parentLineId
                );
              })
              .map((orderToProduct) => {
                return orderToProduct.productId;
              })
              .filter((productId): productId is string => Boolean(productId)),
          );

          if (!checkoutOrderProductIds.size) {
            throw new Error(
              "Not Found error. No checkout products found for order: " +
                order["id"],
            );
          }

          const initialResult = invoiceCheckouts.get(order.id);
          const currentResult =
            await this.modules.ecommerce.order.work?.invoiceCheckout?.({
              orderId: order.id,
              customerId: props.id,
              lines: ordersToProducts.filter(
                (line) => line.orderId === order.id,
              ),
            });
          if (
            initialResult?.checkout.fileId !== currentResult?.checkout.fileId
          ) {
            throw new Error(
              "Conflict error. The service invoice changed before checkout",
            );
          }
          const currencyLink = ordersToBillingModuleCurrencies.find(
            (orderToBillingModuleCurrency) =>
              orderToBillingModuleCurrency.orderId === order["id"],
          );
          const billingModuleCurrencyId =
            currentResult?.checkout.currencyId ??
            currencyLink?.billingModuleCurrencyId;

          if (!billingModuleCurrencyId) {
            throw new Error(
              "Not Found error. No billing module currency id found for order: " +
                order["id"],
            );
          }

          const { amount, type, interval } = checkoutAttributesByOrderId.get(
            order.id,
          )!;

          const work =
            currentResult?.checkout ??
            (await this.modules.ecommerce.order.work?.checkout({
              orderId: order.id,
              customerId: props.id,
              price: amount,
              currencyId: billingModuleCurrencyId,
            }));
          if (
            currencyLink &&
            currencyLink.billingModuleCurrencyId !== billingModuleCurrencyId
          ) {
            await this.modules.ecommerce.ordersToBillingModuleCurrencies.update(
              {
                id: currencyLink.id,
                data: { billingModuleCurrencyId },
              },
            );
          }
          if (
            work?.fileId &&
            (ecommerceModuleOrders.length !== 1 || type !== "one_off")
          ) {
            throw new Error(
              "Conflict error. A service invoice must be paid for its own order",
            );
          }
          if (work) {
            const prepared = metadata.ecommerceModule.orders.find(
              (entry: { id: string }) => entry.id === order.id,
            );
            prepared.orderWork = work;
          }

          if (type === "subscription") {
            const sourceOrderIds = new Set<string>();
            let sourceOrderId = order.subscriptionSourceOrderId;
            while (sourceOrderId) {
              if (sourceOrderIds.has(sourceOrderId)) {
                throw new Error(
                  "Conflict error. Subscription period chain is cyclic",
                );
              }
              sourceOrderIds.add(sourceOrderId);
              const source = await this.modules.ecommerce.order.findById({
                id: sourceOrderId,
              });
              if (!source) {
                throw new Error(
                  "Conflict error. Subscription period source is unavailable",
                );
              }
              sourceOrderId = source.subscriptionSourceOrderId;
            }
            const subjectToEcommerceModuleOrders =
              await this.module.subjectsToEcommerceModuleOrders.find({
                params: {
                  filters: {
                    and: [
                      {
                        column: "subjectId",
                        method: "eq",
                        value: props.id,
                      },
                    ],
                  },
                },
              });

            if (subjectToEcommerceModuleOrders?.length) {
              for (const subjectToEcommerceModuleOrder of subjectToEcommerceModuleOrders) {
                const ecommerceModuleOrder =
                  await this.modules.ecommerce.order.findById({
                    id: subjectToEcommerceModuleOrder.ecommerceModuleOrderId,
                  });

                if (!ecommerceModuleOrder) {
                  continue;
                }

                if (
                  ecommerceModuleOrders
                    .map((order) => order.id)
                    .includes(ecommerceModuleOrder.id)
                ) {
                  continue;
                }
                if (sourceOrderIds.has(ecommerceModuleOrder.id)) {
                  continue;
                }

                if (
                  !ACTIVE_SUBSCRIPTION_ORDER_STATUSES.includes(
                    ecommerceModuleOrder.status,
                  )
                ) {
                  continue;
                }

                if (
                  ecommerceModuleOrder.status === "paying" &&
                  !ecommerceModuleOrder.subscriptionPeriodInvoiceId &&
                  !ecommerceModuleOrder.subscriptionPeriodStartsAt &&
                  !ecommerceModuleOrder.subscriptionPeriodEndsAt
                ) {
                  const settled = await this.dependencies.settledOrderIds({
                    orderIds: [ecommerceModuleOrder.id],
                  });
                  if (!settled.has(ecommerceModuleOrder.id)) {
                    continue;
                  }
                }

                const ecommerceModuleOrderCheckoutAttributes =
                  await this.modules.ecommerce.order.findByIdCheckoutAttributes(
                    {
                      id: ecommerceModuleOrder.id,
                    },
                  );

                if (
                  ecommerceModuleOrderCheckoutAttributes.type !== "subscription"
                ) {
                  continue;
                }

                const existingOrdersToProducts =
                  await this.modules.ecommerce.ordersToProducts.find({
                    params: {
                      filters: {
                        and: [
                          {
                            column: "orderId",
                            method: "eq",
                            value: ecommerceModuleOrder.id,
                          },
                        ],
                      },
                    },
                  });

                if (
                  existingOrdersToProducts?.some((orderToProduct) => {
                    return (
                      !orderToProduct.parentLineId &&
                      checkoutOrderProductIds.has(orderToProduct.productId)
                    );
                  })
                ) {
                  throw new Error(
                    "Validation error. Checking out order has active subscription products.",
                  );
                }
              }
            }
          }

          const existingBillingModulePaymentIntentWithSameBillingModuleCurrencyAndCheckoutAttributes =
            billingModulePaymentIntents.find(
              (billingModulePaymentIntent) =>
                !work &&
                !billingModulePaymentIntent.managedWork &&
                type !== "subscription" &&
                billingModulePaymentIntent.billingModuleCurrencyId ===
                  billingModuleCurrencyId &&
                billingModulePaymentIntent.checkoutAttributesByCurrency.type ===
                  type &&
                billingModulePaymentIntent.checkoutAttributesByCurrency
                  .interval === interval,
            );

          if (
            existingBillingModulePaymentIntentWithSameBillingModuleCurrencyAndCheckoutAttributes
          ) {
            const updatedBillingModulePaymentIntent =
              await this.modules.ecommerce.order.paymentIntent.update({
                id: existingBillingModulePaymentIntentWithSameBillingModuleCurrencyAndCheckoutAttributes
                  .billingModulePaymentIntent.id,
                data: {
                  ...existingBillingModulePaymentIntentWithSameBillingModuleCurrencyAndCheckoutAttributes.billingModulePaymentIntent,
                  amount: addMoney(
                    amount,
                    existingBillingModulePaymentIntentWithSameBillingModuleCurrencyAndCheckoutAttributes
                      .billingModulePaymentIntent.amount,
                  ),
                },
              });

            if (!updatedBillingModulePaymentIntent) {
              throw new Error("Conflict error. Payment intent is unavailable");
            }

            billingModulePaymentIntents.splice(
              billingModulePaymentIntents.indexOf(
                existingBillingModulePaymentIntentWithSameBillingModuleCurrencyAndCheckoutAttributes,
              ),
              1,
            );

            billingModulePaymentIntents.push({
              orderIds: [
                ...existingBillingModulePaymentIntentWithSameBillingModuleCurrencyAndCheckoutAttributes.orderIds,
                order.id,
              ],
              billingModulePaymentIntent: updatedBillingModulePaymentIntent,
              billingModuleCurrencyId,
              checkoutAttributesByCurrency: {
                type,
                interval,
              },
            });

            await createPaymentLinks(
              order.id,
              updatedBillingModulePaymentIntent.id,
            );

            continue;
          }

          const billingModulePaymentIntent =
            await this.modules.ecommerce.order.paymentIntent.create({
              data: {
                amount,
                interval,
                type:
                  (separatePeriodOrderIds.has(order.id) ||
                    internal?.manualSubscriptionPeriod) &&
                  type === "subscription"
                    ? "one_off"
                    : type,
              },
            });

          billingModulePaymentIntents.push({
            orderIds: [order.id],
            managedWork: Boolean(work),
            billingModulePaymentIntent,
            billingModuleCurrencyId,
            checkoutAttributesByCurrency: {
              type,
              interval,
            },
          });

          await createPaymentLinks(order.id, billingModulePaymentIntent.id);
        }

        for (const attempt of billingModulePaymentIntents) {
          await this.modules.billing.paymentIntentsToCurrencies.create({
            data: {
              paymentIntentId: attempt.billingModulePaymentIntent.id,
              currencyId: attempt.billingModuleCurrencyId,
            },
          });
        }
        for (const [paymentIntentId, lines] of pendingReservations) {
          await this.modules.ecommerce.order.ordersToBillingModulePaymentIntents.reserveCharges(
            { paymentIntentId, lines },
          );
        }
        for (const attempt of billingModulePaymentIntents) {
          await this.modules.ecommerce.order.paymentIntent.prepareCheckoutDispatch(
            {
              id: attempt.billingModulePaymentIntent.id,
              provider: props.provider,
              currencyId: attempt.billingModuleCurrencyId,
              metadata: {
                ...(attempt.orderIds.length === 1 &&
                  invoiceCheckouts.get(attempt.orderIds[0])?.checkout
                    .invoiceId && {
                    issuedInvoiceId: invoiceCheckouts.get(attempt.orderIds[0])!
                      .checkout.invoiceId,
                  }),
                ...metadata,
                ...(internal?.providerContractPaymentIntentId
                  ? {
                      providerContractPaymentIntentId:
                        internal.providerContractPaymentIntentId,
                    }
                  : {}),
                ...(this.modules.ecommerce.order.paymentIntent.schedulesSubscriptionPayments(
                  {
                    provider: props.provider,
                  },
                ) &&
                attempt.checkoutAttributesByCurrency.type === "subscription"
                  ? {
                      providerRecurringAmount: moneyFromMinorUnits(
                        attempt.orderIds.reduce((total, orderId) => {
                          const selected = orderQuotes.get(orderId);
                          if (!selected) {
                            return (
                              total +
                              moneyMinorUnits(
                                attempt.billingModulePaymentIntent.amount,
                              )
                            );
                          }
                          return (
                            total +
                            selected.quote.charges
                              .filter(
                                (charge) =>
                                  charge.role === "product" ||
                                  charge.recurrence === "each",
                              )
                              .reduce(
                                (sum, charge) =>
                                  sum + moneyMinorUnits(charge.amount),
                                0n,
                              )
                          );
                        }, 0n),
                      ),
                    }
                  : {}),
                ecommerceModule: {
                  ...metadata.ecommerceModule,
                  orders: metadata.ecommerceModule.orders.filter((order) =>
                    attempt.orderIds.includes(order.id),
                  ),
                },
              },
            },
          );
        }
        if (internal?.deferProviderCheckout) {
          for (const attempt of billingModulePaymentIntents) {
            const invoice = await this.modules.billing.invoice.create({
              data: {
                provider: props.provider,
                status: "draft",
                amount: attempt.billingModulePaymentIntent.amount,
              },
            });
            await this.modules.billing.paymentIntentsToInvoices.create({
              data: {
                paymentIntentId: attempt.billingModulePaymentIntent.id,
                invoiceId: invoice.id,
              },
            });
          }
        }
        return claim;
      },
    );
    if (internal?.deferProviderCheckout) {
      return { billingModule: { invoices: [] as IInvoice[] } };
    }
    const exposedPaymentIntentIds = new Set<string>();
    const preserveFailedCheckout = async (error: unknown): Promise<never> => {
      await Promise.allSettled(
        billingModulePaymentIntents.map(
          async ({ billingModulePaymentIntent }) => {
            if (exposedPaymentIntentIds.has(billingModulePaymentIntent.id)) {
              return;
            }
            const current =
              await this.modules.ecommerce.order.paymentIntent.findById({
                id: billingModulePaymentIntent.id,
              });
            if (
              current &&
              !["succeeded", "failed", "canceled"].includes(current.status)
            ) {
              await this.modules.ecommerce.order.paymentIntent.failUnpaidIntent(
                current.id,
                current.status,
              );
            }
          },
        ),
      );
      // Committed attempts stay in history; later cart changes must survive.
      throw error;
    };

    const settledFreeOrderIds = new Set(
      billingModulePaymentIntents
        .filter((attempt) => attempt.billingModulePaymentIntent.amount === 0)
        .flatMap((attempt) => attempt.orderIds),
    );
    await this.registerCheckoutObservers({
      orderIds: ecommerceModuleOrders.map((order) => order.id),
      subjectId: props.id,
      provider: claim.invoices?.[0]?.provider || props.provider,
      freeOrderIds: settledFreeOrderIds,
    }).catch(preserveFailedCheckout);

    if (claim.invoices) {
      return { billingModule: { invoices: claim.invoices } };
    }

    for (const billingModulePaymentIntent of billingModulePaymentIntents) {
      exposedPaymentIntentIds.add(
        billingModulePaymentIntent.billingModulePaymentIntent.id,
      );
      await subjectPaymentApi
        .ecommerceModuleOrderPaymentProvider({
          id: billingModulePaymentIntent.billingModulePaymentIntent.id,
          data: {
            provider: props.provider,
            metadata: {
              ...metadata,
              ecommerceModule: {
                ...metadata.ecommerceModule,
                orders: metadata.ecommerceModule.orders.filter(
                  (order: { id: string }) =>
                    billingModulePaymentIntent.orderIds.includes(order.id),
                ),
              },
            },
            currencyId: billingModulePaymentIntent.billingModuleCurrencyId,
          },
          options: {
            headers: {
              "X-RBAC-SECRET-KEY": rbacSecretKey,
            },
          },
        })
        .catch(preserveFailedCheckout);
    }

    for (const id of settledFreeOrderIds) {
      await ecommerceModuleOrderApi.check({
        id,
        data: {},
        options: { headers: { "X-RBAC-SECRET-KEY": rbacSecretKey } },
      });
    }

    const billingModulePaymentIntentsToInvoices =
      await this.modules.billing.paymentIntentsToInvoices.find({
        params: {
          filters: {
            and: [
              {
                column: "paymentIntentId",
                method: "inArray",
                value: billingModulePaymentIntents.map(
                  (billingModulePaymentIntent) =>
                    billingModulePaymentIntent.billingModulePaymentIntent.id,
                ),
              },
            ],
          },
        },
      });

    if (!billingModulePaymentIntentsToInvoices?.length) {
      throw new Error(
        "Not Found error. No billing-module payment intent to invoices found",
      );
    }

    const billingModuleInvoices = await this.modules.billing.invoice.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: billingModulePaymentIntentsToInvoices.map(
                (item) => item.invoiceId,
              ),
            },
          ],
        },
      },
    });

    return {
      billingModule: {
        invoices: billingModuleInvoices,
      },
    };
  }
  private async validateOrderProductQuantities(lines: IOrderLine[]) {
    const products = await this.modules.ecommerce.product.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: [...new Set(lines.map((line) => line.productId))],
            },
          ],
        },
      },
    });
    if (!products?.length) {
      throw new Error("Not Found error. No ecommerce module products found");
    }
    const productsById = new Map(
      products.map((product) => [product.id, product]),
    );
    const seen = new Set<string>();
    for (const line of lines) {
      if (line.parentLineId) {
        continue;
      }
      const key = `${line.orderId}/${line.productId}`;
      const product = productsById.get(line.productId);
      assertSingleUnitPerOrder(product, seen.has(key) ? 2 : line.quantity);
      seen.add(key);
    }
    return products;
  }

  private async resumePreparedCheckout(ids: string[]) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY is required");
    }
    for (const id of ids) {
      const intent = await this.modules.ecommerce.order.paymentIntent.findById({
        id,
      });
      if (
        !intent?.checkoutProvider ||
        !intent.checkoutCurrencyId ||
        !intent.checkoutMetadata
      ) {
        throw new Error(
          "Conflict error. Payment attempt has no trusted checkout context",
        );
      }
      await subjectPaymentApi.ecommerceModuleOrderPaymentProvider({
        id,
        data: {
          provider: intent.checkoutProvider,
          currencyId: intent.checkoutCurrencyId,
          metadata: intent.checkoutMetadata as Parameters<
            typeof subjectPaymentApi.ecommerceModuleOrderPaymentProvider
          >[0]["data"]["metadata"],
        },
        options: { headers: { "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY } },
      });
    }
  }

  private async existingAttemptInvoices(
    ids: string[],
    existingInvoices: IInvoice[] = [],
  ) {
    const links = await this.modules.billing.paymentIntentsToInvoices.find({
      params: {
        filters: {
          and: [
            {
              column: "paymentIntentId",
              method: "inArray",
              value: [...new Set(ids)],
            },
          ],
        },
      },
    });
    const invoices = await this.modules.billing.invoice.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: [...new Set(links.map((link) => link.invoiceId))],
            },
          ],
        },
      },
    });
    return {
      billingModule: {
        invoices: [
          ...new Map(
            [...existingInvoices, ...invoices].map((invoice) => [
              invoice.id,
              invoice,
            ]),
          ).values(),
        ],
      },
    };
  }

  private async registerCheckoutObservers(scope: {
    orderIds: string[];
    subjectId: string;
    provider: string;
    freeOrderIds?: Set<string>;
  }) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY is required");
    }
    const rbacSecretKey = RBAC_SECRET_KEY;
    for (const orderId of scope.orderIds) {
      if (!scope.freeOrderIds?.has(orderId)) {
        await broadcastModuleChannelApi.pushMessage({
          data: {
            slug: "observer",
            payload: JSON.stringify({
              expiresAt: new Date(
                Date.now() + 1000 * 60 * 60 * 24,
              ).toISOString(),
              trigger: {
                type: "request",
                method: "POST",
                url: `${NEXT_PUBLIC_API_SERVICE_URL}${orderPaymentIntentsRoute}/${scope.provider}/webhook`,
              },
              pipe: [
                {
                  type: "request",
                  method: "POST",
                  url: `${NEXT_PUBLIC_API_SERVICE_URL}/api/ecommerce/orders/${orderId}/check`,
                  headers: {
                    "X-RBAC-SECRET-KEY": rbacSecretKey,
                  },
                },
                {
                  type: "request",
                  method: "POST",
                  url: `${NEXT_PUBLIC_API_SERVICE_URL}/api/rbac/subjects/${scope.subjectId}/check`,
                  headers: {
                    "X-RBAC-SECRET-KEY": rbacSecretKey,
                  },
                },
              ],
            }),
          },
          options: {
            headers: {
              "X-RBAC-SECRET-KEY": rbacSecretKey,
            },
          },
        });
      }

      const subjectCheckTriggers = [
        {
          method: "PATCH",
          url: `${NEXT_PUBLIC_API_SERVICE_URL}/api/ecommerce/orders/${orderId}`,
        },
        {
          method: "POST",
          url: `${NEXT_PUBLIC_API_SERVICE_URL}/api/ecommerce/orders/${orderId}/check`,
        },
      ];
      for (const trigger of subjectCheckTriggers) {
        await broadcastModuleChannelApi.pushMessage({
          data: {
            expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24).toISOString(),
            slug: "observer",
            payload: JSON.stringify({
              trigger: { type: "request", ...trigger },
              pipe: [
                {
                  type: "request",
                  method: "POST",
                  url: `${NEXT_PUBLIC_API_SERVICE_URL}/api/rbac/subjects/${scope.subjectId}/check`,
                  headers: {
                    "X-RBAC-SECRET-KEY": rbacSecretKey,
                  },
                },
              ],
            }),
          },
          options: {
            headers: {
              "X-RBAC-SECRET-KEY": rbacSecretKey,
            },
          },
        });
      }
    }
  }
}
