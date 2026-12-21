import { Service } from "./set-currency";
const transaction = jest.fn(async (operation: (tx: unknown) => Promise<void>) =>
  operation({}),
);
jest.mock("@sps/shared-backend-database-config", () => ({
  getDrizzle: () => ({ transaction }),
}));
jest.mock("@sps/shared-backend-api", () => ({
  withConsistencyDatabase: (_tx: unknown, operation: () => Promise<void>) =>
    operation(),
}));
function fixture() {
  const currencies = {
    find: jest
      .fn()
      .mockResolvedValue([
        { id: "link", billingModuleCurrencyId: "old-stars" },
      ]),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };
  const service = {
    ecommerceModuleOrderAssertAccess: jest.fn().mockResolvedValue(undefined),
    ecommerceModuleResolveOrderCurrency: jest.fn().mockResolvedValue("usd"),
    modules: {
      ecommerce: {
        storesToProducts: { find: jest.fn().mockResolvedValue([]) },
        ordersToProducts: {
          findSelection: jest
            .fn()
            .mockResolvedValue([{ id: "line", productId: "product" }]),
          updateSelection: jest.fn(),
        },
        product: { findById: jest.fn().mockResolvedValue({ slug: "pro" }) },
        ordersToBillingModuleCurrencies: currencies,
        order: {
          lockForLifecycle: jest.fn(),
          findById: jest
            .fn()
            .mockResolvedValue({ type: "cart", status: "new" }),
          ordersToBillingModulePaymentIntents: {
            findSelection: jest.fn().mockResolvedValue([]),
          },
        },
      },
    },
  };
  return { service, currencies, operation: new Service({ service } as any) };
}
const props = { subjectId: "owner", orderId: "order", currencyId: "usd" };
beforeEach(() => jest.clearAllMocks());
it("replaces the legacy currency association of an active owned cart", async () => {
  const { currencies, operation } = fixture();
  const links: { id: string; billingModuleCurrencyId: string }[] =
    await currencies.find();
  currencies.update.mockImplementation(async ({ id, data }) => {
    Object.assign(links.find((link) => link.id === id)!, data);
  });

  await expect(operation.execute(props)).resolves.toBeUndefined();

  expect(links).toEqual([{ id: "link", billingModuleCurrencyId: "usd" }]);
  expect(currencies.create).not.toHaveBeenCalled();
  expect(currencies.delete).not.toHaveBeenCalled();
});
it("does not read or change a foreign order", async () => {
  const { service, currencies, operation } = fixture();
  service.ecommerceModuleOrderAssertAccess.mockImplementation(
    async ({ subjectId, orderId }) => {
      if (subjectId === "foreign" && orderId === props.orderId) {
        throw new Error("Permission error");
      }
    },
  );
  await expect(
    operation.execute({ ...props, subjectId: "foreign" }),
  ).rejects.toThrow("Permission error");
  expect(service.modules.ecommerce.ordersToProducts.findSelection).not.toHaveBeenCalled();
  expect(service.modules.ecommerce.order.findById).not.toHaveBeenCalled();
  expect(currencies.find).not.toHaveBeenCalled();
  expect(currencies.create).not.toHaveBeenCalled();
  expect(currencies.update).not.toHaveBeenCalled();
  expect(currencies.delete).not.toHaveBeenCalled();
});
it.each(["paying", "paid", "completed"])(
  "refuses an order in %s state",
  async (status) => {
    const { service, currencies, operation } = fixture();
    let links: { id: string; billingModuleCurrencyId: string }[] =
      await currencies.find();
    currencies.find.mockImplementation(async () => links);
    currencies.create.mockImplementation(async ({ data }) => {
      links.push({ id: "created-link", ...data });
    });
    currencies.update.mockImplementation(async ({ id, data }) => {
      Object.assign(links.find((link) => link.id === id)!, data);
    });
    currencies.delete.mockImplementation(async ({ id }) => {
      links = links.filter((link) => link.id !== id);
    });
    service.modules.ecommerce.order.findById.mockResolvedValue({
      type: "cart",
      status,
    });
    await expect(operation.execute(props)).rejects.toThrow(
      "Only an active cart",
    );
    expect(links).toEqual([{ id: "link", billingModuleCurrencyId: "old-stars" }]);
  },
);
it.each(["first", "second"])(
  "validates every product before any currency write when %s lacks a price",
  async (unpricedProductId) => {
    const { service, currencies, operation } = fixture();
    let links: { id: string; billingModuleCurrencyId: string }[] =
      await currencies.find();
    currencies.find.mockImplementation(async () => links);
    currencies.create.mockImplementation(async ({ data }) => {
      links.push({ id: "created-link", ...data });
    });
    currencies.update.mockImplementation(async ({ id, data }) => {
      Object.assign(links.find((link) => link.id === id)!, data);
    });
    currencies.delete.mockImplementation(async ({ id }) => {
      links = links.filter((link) => link.id !== id);
    });
    service.modules.ecommerce.ordersToProducts.findSelection.mockResolvedValue([
      { id: "first-line", productId: "first" },
      { id: "second-line", productId: "second" },
    ]);
    service.ecommerceModuleResolveOrderCurrency.mockImplementation(
      async ({ productId, billingModuleCurrencyId }) => {
        if (productId === unpricedProductId && billingModuleCurrencyId === "usd") {
          throw new Error("No price in USD");
        }
        return "usd";
      },
    );
    await expect(operation.execute(props)).rejects.toThrow("No price in USD");
    expect(links).toEqual([{ id: "link", billingModuleCurrencyId: "old-stars" }]);
  },
);
it("creates a missing currency association", async () => {
  const { currencies, operation } = fixture();
  const links: { orderId: string; billingModuleCurrencyId: string }[] = [];
  currencies.find.mockResolvedValue(links);
  currencies.create.mockImplementation(async ({ data }) => {
    links.push(data);
  });
  await operation.execute(props);
  expect(links).toEqual([{ orderId: "order", billingModuleCurrencyId: "usd" }]);
});
it("normalizes duplicate legacy associations to the selected currency", async () => {
  const { currencies, operation } = fixture();
  let links = [
    { id: "a", billingModuleCurrencyId: "usd" },
    { id: "b", billingModuleCurrencyId: "rub" },
  ];
  currencies.find.mockImplementation(async () => links);
  currencies.create.mockImplementation(async ({ data }) => {
    links.push({ id: "created-link", ...data });
  });
  currencies.update.mockImplementation(async ({ id, data }) => {
    Object.assign(links.find((link) => link.id === id)!, data);
  });
  currencies.delete.mockImplementation(async ({ id }) => {
    links = links.filter((link) => link.id !== id);
  });
  await operation.execute(props);
  expect(links).toEqual([{ id: "a", billingModuleCurrencyId: "usd" }]);
});
it("preserves the currency of a cart with a recorded payment attempt", async () => {
  const { service, currencies, operation } = fixture();
  let links: { id: string; billingModuleCurrencyId: string }[] =
    await currencies.find();
  currencies.find.mockImplementation(async () => links);
  currencies.create.mockImplementation(async ({ data }) => {
    links.push({ id: "created-link", ...data });
  });
  currencies.update.mockImplementation(async ({ id, data }) => {
    Object.assign(links.find((link) => link.id === id)!, data);
  });
  currencies.delete.mockImplementation(async ({ id }) => {
    links = links.filter((link) => link.id !== id);
  });
  service.modules.ecommerce.order.ordersToBillingModulePaymentIntents.findSelection.mockResolvedValue(
    [{ billingModulePaymentIntentId: "intent" }],
  );
  await expect(operation.execute(props)).rejects.toThrow("payment attempt");
  expect(links).toEqual([{ id: "link", billingModuleCurrencyId: "old-stars" }]);
});
