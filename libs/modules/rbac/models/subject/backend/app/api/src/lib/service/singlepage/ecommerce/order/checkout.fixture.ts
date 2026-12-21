import { Service as PaymentIntent } from "@sps/billing/models/payment-intent/backend/app/api/src/lib/service";
const mockCheckoutAttributesByCurrency = jest.fn();
const mockCheckoutAttributes = jest.fn();
export const mockEcommerceOrderCheck = jest.fn();
export const mockEcommerceOrderUpdate = jest.fn();
export const mockBillingModulePaymentIntentCreate = jest.fn();
export const mockBillingModulePaymentIntentUpdate = jest.fn();
export const mockBillingModulePaymentIntentProvider = jest.fn();
export const mockOrdersToBillingModulePaymentIntentsCreate = jest.fn();
const mockOrdersToBillingModulePaymentIntentsDelete = jest.fn();
export const mockBroadcastChannelPushMessage = jest.fn();

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_SECRET_KEY: "test-rbac-secret",
  NEXT_PUBLIC_API_SERVICE_URL: "http://localhost:4000",
}));

jest.mock("@sps/ecommerce/models/order/sdk/server", () => ({
  api: {
    checkoutAttributesByCurrency: (...args: unknown[]) =>
      mockCheckoutAttributesByCurrency(...args),
    checkoutAttributes: (...args: unknown[]) => mockCheckoutAttributes(...args),
    update: (...args: unknown[]) => mockEcommerceOrderUpdate(...args),
    check: (...args: unknown[]) => mockEcommerceOrderCheck(...args),
  },
}));

jest.mock("@sps/rbac/models/subject/sdk/server", () => ({
  api: {
    ecommerceModuleOrderPaymentProvider: (...args: unknown[]) =>
      mockBillingModulePaymentIntentProvider(...args),
  },
}));

jest.mock(
  "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/sdk/server",
  () => ({
    api: {
      delete: (...args: unknown[]) =>
        mockOrdersToBillingModulePaymentIntentsDelete(...args),
    },
  }),
);

import { Service } from "./checkout";

interface ICheckoutTestContextOptions {
  activeOrderProductId?: string;
  productType?: "subscription" | "one_off";
  quoteVersion?: string;
  quotedInterval?: string;
  activeOrderStatus?: string;
  activeOrderSettled?: boolean;
  paymentIntentCreateError?: Error;
  paymentIntentProviderError?: Error;
  checkoutOrderIds?: string[];
  currencyByOrderId?: Record<string, string>;
}

export function createTestContext(props?: ICheckoutTestContextOptions) {
  const productType = props?.productType ?? "subscription";
  const interval = productType === "subscription" ? "month" : undefined;
  const activeOrderProductId = props?.activeOrderProductId ?? "product-target";
  const checkoutOrderIds = props?.checkoutOrderIds ?? ["order-checkout-1"];

  const subject = {
    id: "subject-1",
  };

  const checkoutOrders = checkoutOrderIds.map((id) => ({
    id,
    status: "new",
    type: "cart",
    comment: "",
  }));

  const checkoutOrderById = new Map(
    checkoutOrders.map((checkoutOrder) => [checkoutOrder.id, checkoutOrder]),
  );

  const activeSubscriptionOrder = {
    id: "order-active-1",
    status: props?.activeOrderStatus ?? "paid",
    comment: "",
  };

  const findById = jest.fn().mockResolvedValue(subject);

  const modules = {
    ecommerce: {
      order: {
        find: jest.fn().mockResolvedValue(checkoutOrders),
        lockForLifecycle: jest.fn(),
        update: jest.fn(async (input) => {
          const order = checkoutOrderById.get(input.id);
          if (order) {
            Object.assign(order, input.data);
          }
          await mockEcommerceOrderUpdate(input);
          return order;
        }),
        findById: jest.fn().mockImplementation(({ id }: { id: string }) => {
          if (id === activeSubscriptionOrder.id) {
            return Promise.resolve(activeSubscriptionOrder);
          }

          return Promise.resolve(checkoutOrderById.get(id));
        }),
        findByIdCheckoutAttributesByCurrency: jest.fn().mockResolvedValue({
          amount: 100,
          type: productType,
          interval,
        }),
        findByIdCheckoutAttributes: jest.fn().mockResolvedValue({
          type: productType,
          interval,
        }),
        ordersToBillingModulePaymentIntents: {
          findSelection: jest.fn().mockResolvedValue([]),
          create: jest.fn((input) =>
            mockOrdersToBillingModulePaymentIntentsCreate(input),
          ),
          lockOffers: jest.fn(),
          reserveCharges: jest.fn(async ({ paymentIntentId, lines }) => {
            for (const line of lines) {
              await mockOrdersToBillingModulePaymentIntentsCreate({
                data: {
                  orderId: line.orderId,
                  billingModulePaymentIntentId: paymentIntentId,
                },
              });
            }
          }),
        },
        paymentIntent: {
          paymentProviderPrecision:
            PaymentIntent.prototype.paymentProviderPrecision,
          isWalletDepositPaymentProvider:
            PaymentIntent.prototype.isWalletDepositPaymentProvider,
          isCardPaymentProvider: PaymentIntent.prototype.isCardPaymentProvider,
          schedulesSubscriptionPayments: jest.fn(
            ({ provider }: { provider: string }) => provider === "stripe",
          ),
          prepareCheckoutDispatch: jest.fn(),
          create: jest.fn((input) =>
            mockBillingModulePaymentIntentCreate(input),
          ),
          update: jest.fn((input) =>
            mockBillingModulePaymentIntentUpdate(input),
          ),
          find: jest.fn().mockResolvedValue([]),
          findById: jest.fn().mockResolvedValue({
            id: "payment-intent-1",
            status: "requires_payment_method",
          }),
          failUnpaidIntent: jest.fn(async (id, status) =>
            mockBillingModulePaymentIntentUpdate({
              id,
              data: { status: "failed" },
            }),
          ),
        },
      },
      ordersToProducts: {
        findSelection: jest.fn().mockImplementation((args?: any) => {
          const filters = args?.params?.filters?.and ?? [];
          const inArrayOrderIds = filters.find((filter: any) => {
            return filter.column === "orderId" && filter.method === "inArray";
          });
          const eqOrderId = filters.find((filter: any) => {
            return filter.column === "orderId" && filter.method === "eq";
          });

          if (inArrayOrderIds) {
            return Promise.resolve(
              checkoutOrders.map((checkoutOrder, index) => ({
                id: `otp-checkout-${index + 1}`,
                orderId: checkoutOrder.id,
                productId: "product-target",
                quantity: 1,
                offerId: "offer-target",
                quoteVersion: props?.quoteVersion,
                parentLineId: null,
                destination: {},
              })),
            );
          }

          if (eqOrderId?.value === activeSubscriptionOrder.id) {
            return Promise.resolve([
              {
                id: "otp-active-1",
                orderId: activeSubscriptionOrder.id,
                productId: activeOrderProductId,
                quantity: 1,
              },
            ]);
          }

          return Promise.resolve([]);
        }),
      },
      product: {
        find: jest.fn().mockResolvedValue([
          {
            id: "product-target",
            slug: "paid-product",
            type: productType,
            kind: "digital",
          },
        ]),
      },
      productsToAttributes: {
        find: jest.fn().mockResolvedValue([
          {
            id: "pta-1",
            productId: "product-target",
            attributeId: "attribute-price-1",
          },
          ...(interval
            ? [
                {
                  id: "pta-interval",
                  productId: "product-target",
                  attributeId: "attribute-interval",
                },
              ]
            : []),
        ]),
      },
      attributeKeysToAttributes: {
        find: jest.fn().mockResolvedValue([
          {
            id: "aka-1",
            attributeId: "attribute-price-1",
            attributeKeyId: "attribute-key-price-1",
          },
          ...(interval
            ? [
                {
                  id: "aka-interval",
                  attributeId: "attribute-interval",
                  attributeKeyId: "key-interval",
                },
              ]
            : []),
        ]),
      },
      attributeKey: {
        find: jest.fn().mockResolvedValue([
          {
            id: "attribute-key-price-1",
            type: "price",
          },
          ...(interval ? [{ id: "key-interval", type: "interval" }] : []),
        ]),
      },
      attribute: {
        find: jest.fn().mockResolvedValue([
          {
            id: "attribute-price-1",
            number: "100",
          },
          ...(interval
            ? [{ id: "attribute-interval", string: { en: interval } }]
            : []),
        ]),
      },
      attributesToBillingModuleCurrencies: {
        find: jest.fn().mockResolvedValue([]),
      },
      ordersToBillingModuleCurrencies: {
        find: jest.fn().mockResolvedValue(
          checkoutOrders.map((checkoutOrder, index) => ({
            id: `otbc-${index + 1}`,
            orderId: checkoutOrder.id,
            billingModuleCurrencyId:
              props?.currencyByOrderId?.[checkoutOrder.id] ?? "currency-1",
          })),
        ),
      },
      store: {
        find: jest
          .fn()
          .mockResolvedValue([{ id: "store-1", title: { en: "Seller" } }]),
      },
      storesToProducts: {
        quoteMany: jest.fn(async (inputs) =>
          inputs.map((input) => ({
            offerId: input.offerId,
            productId: "product-target",
            storeId: "store-1",
            currencyId: input.currencyId,
            quantity: input.quantity,
            amount: "100",
            issues: [],
            currencyIds: [input.currencyId],
            serviceOptions: [],
            version: "v1",
            subscriptionInterval: props?.quotedInterval ?? interval,
            expiresAt: new Date(Date.now() + 60_000).toISOString(),
            charges: [
              {
                offerId: input.offerId,
                productId: "product-target",
                storeId: "store-1",
                providerStoreId: "store-1",
                lineId: input.lineId,
                role: "product",
                recurrence: "each",
                quantity: input.quantity,
                stockQuantity: null,
                amount: "100",
                formula: "unit_price * quantity",
                formulaVersion: "v1",
                inputs: {},
              },
            ],
          })),
        ),
        quotesUnderLock: jest.fn(async (_inputs, previews) => previews),
      },
    } as any,
    billing: {
      paymentIntentsToCurrencies: { create: jest.fn(async () => ({})) },
      currency: {
        find: jest
          .fn()
          .mockResolvedValue(
            [
              ...new Set(
                checkoutOrders.map(
                  (order) =>
                    props?.currencyByOrderId?.[order.id] ?? "currency-1",
                ),
              ),
            ].map((id) => ({ id, slug: "usd", symbol: "$" })),
          ),
      },
      paymentIntentsToInvoices: {
        find: jest.fn().mockResolvedValue([
          {
            id: "pitin-1",
            paymentIntentId: "payment-intent-1",
            invoiceId: "invoice-1",
          },
        ]),
      },
      invoice: {
        find: jest.fn().mockResolvedValue([
          {
            id: "invoice-1",
            paymentUrl: "https://pay.test/invoice-1",
          },
        ]),
      },
    } as any,
  };

  const subjectsToEcommerceModuleOrders = {
    find: jest.fn().mockResolvedValue([
      ...checkoutOrders.map((order) => ({
        subjectId: subject.id,
        ecommerceModuleOrderId: order.id,
      })),
      {
        id: "stemo-1",
        subjectId: subject.id,
        ecommerceModuleOrderId: activeSubscriptionOrder.id,
      },
    ]),
  } as any;

  let transactionActive = false;
  const repository = {
    withSubjectLock: jest.fn(async (_scope, operation) => {
      if (transactionActive) {
        return operation();
      }
      const snapshot = structuredClone(checkoutOrders);
      transactionActive = true;
      try {
        return await operation();
      } catch (error) {
        for (const [index, order] of checkoutOrders.entries()) {
          Object.assign(order, snapshot[index]);
        }
        throw error;
      } finally {
        transactionActive = false;
      }
    }),
  };
  const service = new Service({
    assertPaymentStage: jest.fn().mockResolvedValue(undefined),
    repository,
    settledOrderIds: jest.fn(
      async ({ orderIds }) =>
        new Set(
          props?.activeOrderSettled &&
            orderIds.includes(activeSubscriptionOrder.id)
            ? [activeSubscriptionOrder.id]
            : [],
        ),
    ),
    findById,
    modules,
    module: {
      subjectsToEcommerceModuleOrders,
      subjectsToBillingModuleWallets: {
        accessible: jest.fn().mockResolvedValue([]),
      } as any,
    },
  });

  mockCheckoutAttributesByCurrency.mockResolvedValue({
    amount: 100,
    type: productType,
    interval,
  });
  mockCheckoutAttributes.mockResolvedValue({
    amount: 100,
    type: productType,
    interval,
  });

  if (props?.paymentIntentCreateError) {
    mockBillingModulePaymentIntentCreate.mockRejectedValue(
      props.paymentIntentCreateError,
    );
  } else {
    mockBillingModulePaymentIntentCreate.mockResolvedValue({
      id: "payment-intent-1",
      amount: 100,
      interval,
      type: productType,
    });
  }

  mockBillingModulePaymentIntentUpdate.mockResolvedValue({
    id: "payment-intent-1",
    amount: 200,
    interval,
    type: productType,
  });

  if (props?.paymentIntentProviderError) {
    mockBillingModulePaymentIntentProvider.mockRejectedValue(
      props.paymentIntentProviderError,
    );
  } else {
    mockBillingModulePaymentIntentProvider.mockResolvedValue({});
  }

  mockOrdersToBillingModulePaymentIntentsCreate.mockResolvedValue({
    id: "otbmpi-1",
  });
  mockOrdersToBillingModulePaymentIntentsDelete.mockResolvedValue({
    id: "otbmpi-1",
  });
  mockBroadcastChannelPushMessage.mockResolvedValue({ ok: true });
  mockEcommerceOrderUpdate.mockResolvedValue({
    id: checkoutOrders[0]?.id ?? "order-checkout-1",
    status: "updated",
  });

  return {
    service,
    checkoutOrders,
    activeSubscriptionOrder,
    repository,
    transactionActive: () => transactionActive,
  };
}
