import { Service as EcommerceOrderWork } from "@sps/ecommerce/models/order/backend/app/api/src/lib/service/singlepage/work";
import { Service } from "./order-summary";

const orderLine = {
  id: "line",
  orderId: "order",
  productId: "product",
  offerId: "chosen",
  parentLineId: null,
  quantity: 2,
};

function setup() {
  const currency = { id: "rub", slug: "rub", symbol: "₽", minorUnitDigits: 2 };
  const findByIdTotal = jest.fn().mockResolvedValue({
    availableCurrencyIds: ["rub"],
    totals: [{ total: 1590, billingModuleCurrency: currency }],
    unpriced: [],
  });
  const assertAccess = jest.fn().mockResolvedValue(undefined);
  const ecommerce = {
    order: {
      findById: jest.fn().mockResolvedValue({ id: "order", type: "cart" }),
      walletSettlement: { history: jest.fn() },
      findByIdTotal,
      work: {
        tariff: EcommerceOrderWork.prototype.tariff,
        findByOrder: jest.fn().mockResolvedValue(undefined),
        resultPriceForOrder: jest.fn().mockResolvedValue(undefined),
      },
    },
    ordersToProducts: {
      findSelection: jest.fn().mockResolvedValue([orderLine]),
    },
    product: {
      findById: jest.fn().mockResolvedValue({
        id: "product",
        slug: "cover",
        title: { ru: "Обложка" },
        shortDescription: {},
        type: "one_off",
        variant: "default",
        metadata: { internal: "must not be projected" },
      }),
    },
    ordersToBillingModulePaymentIntents: {
      findSelection: jest.fn().mockResolvedValue([]),
    },
    ordersToBillingModuleCurrencies: {
      find: jest.fn().mockResolvedValue([{ billingModuleCurrencyId: "rub" }]),
    },
  };
  const tasks = { find: jest.fn().mockResolvedValue([]) };
  const transactions = { forTasks: jest.fn().mockResolvedValue([]) };
  const billing = {
    currency: { findById: jest.fn().mockResolvedValue(currency) },
  };
  const service = new Service({
    module: { subjectsToBillingModuleTransactions: transactions },
    modules: {
      ecommerce: { ...ecommerce, ordersToCrmModuleTasks: tasks },
      billing,
    },
    ecommerceModuleOrderAssertAccess: assertAccess,
  } as unknown as ConstructorParameters<typeof Service>[0]);
  return {
    service,
    ecommerce,
    assertAccess,
    findByIdTotal,
    tasks,
    transactions,
  };
}

const scope = {
  subjectId: "customer",
  orderId: "order",
  productId: "product",
  offerId: "chosen",
};

it("projects the purchased line, published product fields and total in the selected currency", async () => {
  const { service, ecommerce, assertAccess } = setup();
  assertAccess.mockImplementation(async ({ subjectId, orderId }) => {
    if (subjectId !== scope.subjectId || orderId !== scope.orderId) {
      throw new Error("Permission error. Foreign order");
    }
  });
  ecommerce.ordersToProducts.findSelection.mockResolvedValue([
    { ...orderLine, id: "other-offer", offerId: "other", quantity: 3 },
    {
      ...orderLine,
      id: "other-order-line",
      orderId: "other-order",
      quantity: 4,
    },
    { ...orderLine, id: "child-line", parentLineId: orderLine.id, quantity: 5 },
    orderLine,
  ]);

  await expect(service.find(scope)).resolves.toEqual({
    product: {
      id: "product",
      slug: "cover",
      title: { ru: "Обложка" },
      shortDescription: {},
      type: "one_off",
    },
    quantity: 2,
    offerId: "chosen",
    total: { amount: 1590, symbol: "₽", precision: 2 },
  });
  await expect(
    service.find({ ...scope, subjectId: "other-customer" }),
  ).resolves.toBeUndefined();
});

it("adds fractional prices exactly for a multi-line order", async () => {
  const { service, findByIdTotal } = setup();
  const currency = { id: "rub", slug: "rub", symbol: "₽", minorUnitDigits: 2 };
  findByIdTotal.mockResolvedValue({
    availableCurrencyIds: ["rub"],
    totals: [0.1, 0.2].map((total) => ({
      total,
      billingModuleCurrency: currency,
    })),
    unpriced: [],
  });
  expect((await service.total("order", "cart"))?.amount).toBe(0.3);
});

it("preserves the product and quantity on an older order without repricing history", async () => {
  const { service, ecommerce } = setup();
  ecommerce.ordersToProducts.findSelection.mockResolvedValue([
    { ...orderLine, offerId: null },
  ]);

  expect((await service.find(scope))?.total).toEqual({
    amount: 1590,
    symbol: "₽",
    precision: 2,
  });
  ecommerce.order.findById.mockResolvedValue({ id: "order", type: "history" });

  await expect(service.find(scope)).resolves.toStrictEqual({
    product: {
      id: "product",
      slug: "cover",
      title: { ru: "Обложка" },
      shortDescription: {},
      type: "one_off",
    },
    quantity: 2,
    offerId: undefined,
    total: undefined,
  });
});

it("uses the order's saved purchase price when history has a snapshot", async () => {
  const { service, ecommerce, findByIdTotal } = setup();
  ecommerce.order.findById.mockResolvedValue({ id: "order", type: "history" });
  ecommerce.ordersToBillingModulePaymentIntents.findSelection.mockResolvedValue([
    { orderId: "order", purchaseSnapshot: { version: 1 } },
  ]);
  findByIdTotal.mockImplementation(async ({ id }) => ({
    availableCurrencyIds: ["rub"],
    totals: [
      {
        total: id === scope.orderId ? 1290 : 1590,
        billingModuleCurrency: {
          id: "rub",
          slug: "rub",
          symbol: "₽",
          minorUnitDigits: 2,
        },
      },
    ],
    unpriced: [],
  }));

  expect((await service.find(scope))?.total).toEqual({
    amount: 1290,
    symbol: "₽",
    precision: 2,
  });
});

it.each(["cart", "history"])(
  "shows payments of the selected order in %s",
  async (type) => {
    const { service, ecommerce, transactions, tasks } = setup();
    ecommerce.order.findById.mockResolvedValue({ id: scope.orderId, type });
    ecommerce.order.work.findByOrder.mockImplementation(async (orderId) => ({
      paymentMode: "metered",
      taskId: "main",
      storeId: "store",
      customerId: "buyer",
      orderId,
      workPricing: { mode: "metered", currencyId: "rub" },
    }));
    const payments = new Map([
      [scope.orderId, { rub: { paid: "0.055", refunded: "0.015", expenses: "12" } }],
      ["other-order", { rub: { paid: "9", refunded: "0", expenses: "0" } }],
    ]);
    ecommerce.order.walletSettlement.history.mockImplementation(
      async ({ orderId, includeExpenses }) => {
        if (includeExpenses) {
          throw new Error("Conflict error. Payment allocation has no receipt");
        }
        return { totals: payments.get(orderId) ?? {} };
      },
    );
    const unavailable = new Error("Task payment data unavailable");
    tasks.find.mockRejectedValue(unavailable);
    transactions.forTasks.mockRejectedValue(unavailable);

    expect((await service.find(scope))?.total).toEqual({
      amount: 0.055,
      exactAmount: "0.055",
      symbol: "₽",
      currencySlug: "rub",
      precision: 2,
    });
    payments.delete(scope.orderId);
    expect((await service.find(scope))?.total).toEqual({
      amount: 0,
      exactAmount: "0",
      symbol: "₽",
      currencySlug: "rub",
      precision: 2,
    });
  },
);

it("omits a different offer and reads no order data for an unrelated subject", async () => {
  const { service, ecommerce, assertAccess } = setup();
  assertAccess.mockImplementation(async ({ subjectId }) => {
    if (subjectId !== scope.subjectId) {
      throw new Error("Permission error. Foreign order");
    }
  });
  ecommerce.product.findById.mockRejectedValue(
    new Error("Product data unavailable"),
  );

  await expect(
    service.find({ ...scope, offerId: "other" }),
  ).resolves.toBeUndefined();

  ecommerce.order.findById.mockRejectedValue(new Error("Order data unavailable"));
  ecommerce.ordersToProducts.findSelection.mockRejectedValue(
    new Error("Order lines unavailable"),
  );
  await expect(
    service.find({ ...scope, subjectId: "other-customer" }),
  ).resolves.toBeUndefined();
});

it("reads each accessible order in the task store with the purchased variants and quantities", async () => {
  const ecommerce = {
    storesToOrders: {
      find: jest.fn(async ({ params }) => [
        {
          storeId:
            params.filters.and[0].value === "elsewhere"
              ? "other-store"
              : "store",
        },
      ]),
    },
    order: { findById: jest.fn(async ({ id }) => ({ id, status: "new" })) },
    ordersToProducts: {
      findSelection: jest.fn(async () => [
        { orderId: "order", productId: "desk", offerId: "oak", quantity: 2 },
        { orderId: "order", productId: "desk", offerId: "pine", quantity: 1 },
        { orderId: "second", productId: "desk", offerId: "pine", quantity: 4 },
        { orderId: "foreign", productId: "desk", offerId: "oak", quantity: 5 },
        { orderId: "elsewhere", productId: "desk", offerId: "oak", quantity: 6 },
      ]),
    },
    product: {
      find: jest.fn(async () => [
        {
          id: "desk",
          title: { en: "Desk" },
          shortDescription: { en: "120 cm" },
          metadata: { credential: "excluded" },
        },
      ]),
    },
    storesToProducts: {
      find: jest.fn(async () =>
        ["oak", "pine"].map((id) => ({
          id,
          productId: "desk",
          storeId: "store",
          configurationKey: id,
        })),
      ),
    },
  };
  const service = new Service({
    ecommerceModuleOrderAssertAccess: jest.fn(async ({ subjectId, orderId }) => {
      if (subjectId !== "buyer" || orderId === "foreign") {
        throw new Error(
          "Permission error. Order does not belong to the current subject",
        );
      }
    }),
    modules: { ecommerce },
  } as never);
  const scope = {
    id: "task",
    customerId: "buyer",
    storeId: "store",
    orderId: "order",
    orderIds: ["order", "second", "foreign", "elsewhere"],
  };
  expect(await service.forRun(scope)).toEqual([
    {
      orderId: "order",
      status: "new",
      items: [
        { product: "Desk", variant: "oak", quantity: 2, description: "120 cm" },
        {
          product: "Desk",
          variant: "pine",
          quantity: 1,
          description: "120 cm",
        },
      ],
    },
    {
      orderId: "second",
      status: "new",
      items: [
        { product: "Desk", variant: "pine", quantity: 4, description: "120 cm" },
      ],
    },
  ]);
  expect(await service.forRun({ ...scope, customerId: "other-buyer" })).toEqual(
    [],
  );
});
