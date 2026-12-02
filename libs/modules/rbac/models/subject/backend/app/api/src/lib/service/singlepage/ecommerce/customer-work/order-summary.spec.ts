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
      findByIdTotal,
      work: {
        tariff: EcommerceOrderWork.prototype.tariff,
        findByOrder: jest.fn().mockResolvedValue(undefined),
        resultPriceForOrder: jest.fn().mockResolvedValue(undefined),
      },
    },
    ordersToProducts: { find: jest.fn().mockResolvedValue([orderLine]) },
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
      find: jest.fn().mockResolvedValue([]),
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
      ecommerce,
      crm: { tasksToEcommerceModuleOrders: tasks },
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
  ecommerce.ordersToProducts.find.mockResolvedValue([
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
  ecommerce.ordersToBillingModulePaymentIntents.find.mockResolvedValue([
    { orderId: "order", purchaseSnapshot: { version: 1 } },
  ]);

  expect((await service.find(scope))?.total?.amount).toBe(1590);
  expect(findByIdTotal).toHaveBeenCalledWith({ id: "order" });
});

it.each(["cart", "history"])(
  "shows posted buyer charges across all order tasks in %s",
  async (type) => {
    const { service, ecommerce, findByIdTotal, transactions, tasks } = setup();
    ecommerce.order.work.findByOrder.mockResolvedValue({
      paymentMode: "work-tokens",
      taskId: "main",
      storeId: "store",
      customerId: "buyer",
      orderId: "order",
      workTokenTariff: { currencyId: "rub" },
    });
    const links = [
      { taskId: "main", orderId: "order" },
      { taskId: "extra", orderId: "order" },
    ];
    tasks.find.mockResolvedValue(links);
    transactions.forTasks.mockResolvedValue([
      {
        amount: "0.055",
        currencyId: "rub",
        taskId: "main",
        kind: "transfer",
        state: "posted",
      },
      {
        id: "partially-advanced",
        amount: "0.12",
        currencyId: "rub",
        taskId: "extra",
        kind: "reserve",
        state: "settled",
        settlement: { workAmount: "0.06" },
      },
      {
        reservationId: "partially-advanced",
        amount: "0.02",
        currencyId: "rub",
        taskId: "extra",
        kind: "transfer",
        state: "posted",
      },
    ]);
    await expect(service.total("order", type)).resolves.toEqual({
      amount: 0.115,
      exactAmount: "0.115",
      symbol: "₽",
      currencySlug: "rub",
      precision: 2,
    });
    expect(transactions.forTasks).toHaveBeenCalledWith(
      "store",
      ["main", "extra"],
      { senderId: "buyer" },
    );
    expect(findByIdTotal).not.toHaveBeenCalled();
    tasks.find
      .mockResolvedValueOnce(links)
      .mockResolvedValueOnce([
        ...links,
        { taskId: "extra", orderId: "other-order" },
      ]);
    await expect(service.total("order", type)).resolves.toBeUndefined();
    transactions.forTasks.mockResolvedValue([]);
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
