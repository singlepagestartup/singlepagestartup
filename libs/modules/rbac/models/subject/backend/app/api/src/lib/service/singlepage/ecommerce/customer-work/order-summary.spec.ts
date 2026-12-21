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
  const { service, assertAccess } = setup();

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
  expect(assertAccess).toHaveBeenCalledWith({
    subjectId: "customer",
    orderId: "order",
  });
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
  const { service, ecommerce, findByIdTotal } = setup();
  ecommerce.order.findById.mockResolvedValue({ id: "order", type: "history" });
  ecommerce.ordersToProducts.findSelection.mockResolvedValue([
    { ...orderLine, offerId: null },
  ]);

  const summary = await service.find(scope);

  expect(summary?.product.slug).toBe("cover");
  expect(summary?.quantity).toBe(2);
  expect(summary?.offerId).toBeUndefined();
  expect(summary?.total).toBeUndefined();
  expect(findByIdTotal).not.toHaveBeenCalled();
});

it("uses the order's saved purchase price when history has a snapshot", async () => {
  const { service, ecommerce, findByIdTotal } = setup();
  ecommerce.order.findById.mockResolvedValue({ id: "order", type: "history" });
  ecommerce.ordersToBillingModulePaymentIntents.findSelection.mockResolvedValue(
    [{ orderId: "order", purchaseSnapshot: { version: 1 } }],
  );

  expect((await service.find(scope))?.total?.amount).toBe(1590);
  expect(findByIdTotal).toHaveBeenCalledWith({ id: "order" });
});

it.each(["cart", "history"])(
  "shows payments of the selected order in %s",
  async (type) => {
    const { service, ecommerce, findByIdTotal, transactions, tasks } = setup();
    ecommerce.order.work.findByOrder.mockResolvedValue({
      paymentMode: "metered",
      taskId: "main",
      storeId: "store",
      customerId: "buyer",
      orderId: "order",
      workPricing: { mode: "metered", currencyId: "rub" },
    });
    ecommerce.order.walletSettlement.history.mockResolvedValue({
      totals: { rub: { paid: "0.055", refunded: "0.015", expenses: "12" } },
    });
    await expect(service.total("order", type)).resolves.toEqual({
      amount: 0.055,
      exactAmount: "0.055",
      symbol: "₽",
      currencySlug: "rub",
      precision: 2,
    });
    expect(ecommerce.order.walletSettlement.history).toHaveBeenCalledWith({
      orderId: "order",
      includeExpenses: false,
    });
    expect(tasks.find).not.toHaveBeenCalled();
    expect(transactions.forTasks).not.toHaveBeenCalled();
    expect(findByIdTotal).not.toHaveBeenCalled();
    ecommerce.order.walletSettlement.history.mockResolvedValue({ totals: {} });
    await expect(service.total("order", type)).resolves.toEqual({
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

  await expect(
    service.find({ ...scope, offerId: "other" }),
  ).resolves.toBeUndefined();
  expect(ecommerce.product.findById).not.toHaveBeenCalled();

  ecommerce.order.findById.mockClear();
  assertAccess.mockRejectedValueOnce(
    new Error("Permission error. Foreign order"),
  );
  await expect(service.find(scope)).resolves.toBeUndefined();
  expect(ecommerce.order.findById).not.toHaveBeenCalled();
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
    ecommerceModuleOrderAssertAccess: jest.fn(async ({ orderId }) => {
      if (orderId === "foreign") {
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
    orderIds: ["order", "foreign", "elsewhere"],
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
  ]);
  expect(ecommerce.ordersToProducts.findSelection).toHaveBeenCalledTimes(1);
});
