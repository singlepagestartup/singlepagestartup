import { Service } from "./repeat";
import { ECOMMERCE_ORDER_LINE_QUANTITY_BOUNDS as quantityBounds } from "@sps/shared-utils";

const props = {
  subjectId: "subject",
  orderId: "history",
};

function fixture() {
  const source = {
    id: "history",
    type: "history",
    status: "paying",
    receipt: "original receipt",
    comment: "original comment",
    subscriptionPeriodInvoiceId: "original-invoice",
  };
  const carts = [
    { id: "cart-z", type: "cart", status: "new" },
    { id: "cart-a", type: "cart", status: "new" },
  ];
  const lines = [
    { id: "line-a", orderId: source.id, productId: "product-a", quantity: 2 },
    { id: "line-b", orderId: source.id, productId: "product-b", quantity: 5 },
  ];
  const orders = new Map([source, ...carts].map((order) => [order.id, order]));
  const saved = {
    orders,
    lines: [] as Record<string, unknown>[],
    owners: [] as Record<string, unknown>[],
    stores: [] as Record<string, unknown>[],
    currencies: [] as Record<string, unknown>[],
    payments: [] as Record<string, unknown>[],
  };
  const append =
    (rows: Record<string, unknown>[]) =>
    async ({ data }: { data: Record<string, unknown> }) => {
      rows.push(structuredClone(data));
      return { ...data, id: String(rows.length) };
    };
  const service = {
    ecommerceModuleOrderRetryableIds: jest.fn(
      async ({ orders }) =>
        new Set(
          orders
            .filter(
              (order) =>
                order.type === "history" &&
                ["paying", "failed", "canceling", "canceled"].includes(
                  order.status,
                ),
            )
            .map((order) => order.id),
        ),
    ),
    ecommerceModuleOrderAssertAccess: jest.fn().mockResolvedValue(undefined),
    ecommerceModuleResolveOrderCurrency: jest
      .fn()
      .mockResolvedValue("currency"),
    module: {
      action: { findOperations: jest.fn().mockResolvedValue([]) },
      subjectsToEcommerceModuleOrders: {
        find: jest.fn(async ({ params }) => {
          const orderId = params.filters.and.find(
            (filter) => filter.column === "ecommerceModuleOrderId",
          )?.value;
          return [source, ...carts]
            .filter((order) => !orderId || order.id === orderId)
            .map((order) => ({
              subjectId: "subject",
              ecommerceModuleOrderId: order.id,
            }));
        }),
        create: append(saved.owners),
      },
    },
    modules: {
      ecommerce: {
        storesToProducts: { find: jest.fn().mockResolvedValue([]) },
        product: {
          findById: jest.fn(
            async ({
              id,
            }: {
              id: string;
            }): Promise<{ id: string; slug: string } | null> => ({
              id,
              slug: id,
            }),
          ),
        },
        store: { findById: jest.fn().mockResolvedValue({ id: "store" }) },
        ordersToProducts: {
          findSelection: jest.fn().mockResolvedValue(lines),
          createSelection: append(saved.lines),
        },
        storesToOrders: {
          find: jest
            .fn()
            .mockResolvedValue([{ orderId: source.id, storeId: "store" }]),
          create: append(saved.stores),
        },
        ordersToBillingModuleCurrencies: {
          find: jest
            .fn()
            .mockResolvedValue([
              { orderId: source.id, billingModuleCurrencyId: "currency" },
            ]),
          create: append(saved.currencies),
        },
        order: {
          find: jest.fn().mockResolvedValue(carts),
          findById: jest.fn(async ({ id }: { id: string }) => {
            return orders.get(id);
          }),
          lockForLifecycle: jest.fn(),
          delete: async ({ id }: { id: string }) => orders.delete(id),
          create: async ({
            data,
          }: {
            data: Omit<(typeof carts)[number], "id">;
          }) => {
            const id = orders.has("new-order") ? "extra-order" : "new-order";
            const order = { ...data, id };
            orders.set(id, order);
            return order;
          },
          update: async ({
            id,
            data,
          }: {
            id: string;
            data: Record<string, unknown>;
          }) => Object.assign(orders.get(id)!, data),
          findByIdCheckoutAttributesByCurrency: jest.fn().mockResolvedValue({
            amount: 1050,
            type: "one_off",
          }),
          ordersToBillingModulePaymentIntents: {
            findSelection: jest.fn().mockResolvedValue([]),
            create: append(saved.payments),
            lockOffers: jest.fn(),
          },
          paymentIntent: {
            findById: jest.fn().mockResolvedValue({ status: "failed" }),
          },
        },
      },
      billing: {
        currency: { findById: jest.fn().mockResolvedValue({ id: "currency" }) },
        paymentIntentsToInvoices: { find: jest.fn().mockResolvedValue([]) },
      },
    },
  };
  const repository = {
    withSubjectLock: jest.fn(async (_scope, operation) => operation()),
  };
  const operation = new Service({ repository, service } as any);
  async function expectRefusal(reason: string, request = props) {
    const before = structuredClone({ saved, source, lines });
    await expect(operation.execute(request)).rejects.toThrow(reason);
    expect({ saved, source, lines }).toEqual(before);
  }
  return { source, carts, lines, service, operation, saved, expectRefusal };
}

it("rejects copying a closed offer into a new cart before changing the existing cart", async () => {
  const f = fixture();
  const ecommerce = f.service.modules.ecommerce;
  ecommerce.ordersToProducts.findSelection.mockResolvedValue([
    { ...f.lines[0], offerId: "closed-offer" },
  ]);
  ecommerce.storesToProducts.find.mockResolvedValue([
    { id: "closed-offer", settings: { closedForNewOrders: true } },
  ]);
  await f.expectRefusal("original offer is closed to new orders");
});

it.each(["paying", "failed", "canceling", "canceled"])(
  "rebuilds one fresh multiline cart from %s history and replaces all current carts",
  async (status) => {
    const f = fixture();
    f.source.status = status;
    f.service.ecommerceModuleResolveOrderCurrency.mockImplementation(
      async ({ productId, billingModuleCurrencyId }) =>
        productId === "product-b" && billingModuleCurrencyId === "currency"
          ? "other-currency"
          : "currency",
    );
    await f.expectRefusal("Source order currency is unavailable");
    const original = structuredClone(f.source);
    f.service.ecommerceModuleResolveOrderCurrency.mockResolvedValue("currency");
    await expect(f.operation.execute(props)).resolves.toEqual({
      orderIds: ["new-order"],
    });
    expect(Object.fromEntries(f.saved.orders)).toEqual({
      history: original,
      "new-order": { id: "new-order", type: "cart", status: "new" },
    });
    expect(f.saved.owners).toEqual([
      { subjectId: props.subjectId, ecommerceModuleOrderId: "new-order" },
    ]);
    expect(f.saved.lines).toHaveLength(2);
    expect(f.saved.lines).toEqual(
      expect.arrayContaining([
        { orderId: "new-order", productId: "product-a", quantity: 2 },
        { orderId: "new-order", productId: "product-b", quantity: 5 },
      ]),
    );
    expect(f.saved.stores).toEqual([
      { orderId: "new-order", storeId: "store" },
    ]);
    expect(f.saved.currencies).toEqual([
      { orderId: "new-order", billingModuleCurrencyId: "currency" },
    ]);
    expect(f.saved.payments).toEqual([]);
  },
);

it.each([
  { subjectId: "another-subject", orderId: props.orderId },
  { subjectId: props.subjectId, orderId: "another-order" },
])(
  "rejects access to another subject or source before reading the order graph (%j)",
  async (request) => {
    const f = fixture();
    f.service.ecommerceModuleOrderAssertAccess.mockImplementation(
      async ({ subjectId, orderId }) => {
        if (subjectId === request.subjectId && orderId === request.orderId) {
          throw new Error("Permission error");
        }
      },
    );
    await f.expectRefusal("Permission error", request);
    const ecommerce = f.service.modules.ecommerce;
    expect(ecommerce.order.find).not.toHaveBeenCalled();
    expect(ecommerce.ordersToProducts.findSelection).not.toHaveBeenCalled();
  },
);

it.each(["cart", "draft"])("rejects a source with type %s", async (type) => {
  const f = fixture();
  f.source.type = type;
  await f.expectRefusal("Only an unpaid history order");
});

it.each([0, -1, 1.5, quantityBounds.max + 1])(
  "preserves the current cart when a later source quantity is invalid: %s",
  async (quantity) => {
    const f = fixture();
    f.lines[1].quantity = quantity;
    await f.expectRefusal("Quantity must be an integer");
  },
);

it("rejects repeating a legacy line when the store has closed its only offer", async () => {
  const f = fixture();
  const ecommerce = f.service.modules.ecommerce;
  const offer = {
    id: "offer-b",
    productId: "product-b",
    storeId: "store",
    variant: "default",
    settings: { closedForNewOrders: true },
  };
  ecommerce.storesToProducts.find.mockResolvedValue([offer]);
  await f.expectRefusal("original offer is closed to new orders");

  offer.settings.closedForNewOrders = false;
  await expect(f.operation.execute(props)).resolves.toEqual({
    orderIds: ["new-order"],
  });
  expect(f.saved.lines).toContainEqual(
    expect.objectContaining({
      orderId: "new-order",
      productId: "product-b",
      quantity: 5,
    }),
  );
});

it("keeps the current cart when current product checkout attributes became incompatible", async () => {
  const f = fixture();
  const checkoutAttributes =
    f.service.modules.ecommerce.order.findByIdCheckoutAttributesByCurrency;
  const findCheckoutAttributes = checkoutAttributes.getMockImplementation()!;
  checkoutAttributes.mockImplementation(async (request) => {
    if (
      request.id === f.source.id &&
      request.billingModuleCurrencyId === "currency"
    ) {
      throw new Error("Not Found error. Order has multiple product types");
    }
    return findCheckoutAttributes(request);
  });
  await f.expectRefusal("multiple product types");
});

it.each([
  ["products", "Source order has no products"],
  ["product", "Source order product is unavailable"],
  ["store", "Source order store is unavailable"],
  ["currency", "Source order currency is unavailable"],
  ["price", "Price removed"],
])(
  "validates unavailable %s before replacing the cart",
  async (missing, message) => {
    const f = fixture();
    if (missing === "products") {
      f.service.modules.ecommerce.ordersToProducts.findSelection.mockResolvedValue(
        [],
      );
    }
    if (missing === "product") {
      f.service.modules.ecommerce.product.findById.mockResolvedValueOnce(null);
    }
    if (missing === "store") {
      f.service.modules.ecommerce.store.findById.mockResolvedValue(null);
    }
    if (missing === "currency") {
      f.service.modules.billing.currency.findById.mockResolvedValue(null);
    }
    if (missing === "price") {
      f.service.ecommerceModuleResolveOrderCurrency.mockRejectedValueOnce(
        new Error("Validation error. Price removed"),
      );
    }
    await f.expectRefusal(`Validation error. ${message}`);
  },
);

it.each(["store", "currency"])(
  "preserves the cart if the source has ambiguous %s links",
  async (association) => {
    const f = fixture();
    if (association === "store") {
      f.service.modules.ecommerce.storesToOrders.find.mockResolvedValue([
        { storeId: "store" },
        { storeId: "another-store" },
      ]);
    } else {
      f.service.modules.ecommerce.ordersToBillingModuleCurrencies.find.mockResolvedValue(
        [
          { billingModuleCurrencyId: "currency" },
          { billingModuleCurrencyId: "another-currency" },
        ],
      );
    }
    await f.expectRefusal(`one ${association}`);
  },
);

it("leaves an order that became history under its lifecycle lock untouched", async () => {
  const f = fixture();
  const { order } = f.service.modules.ecommerce;
  const { orders } = f.saved;
  order.lockForLifecycle.mockImplementation(async ({ id }) => {
    if (id === "cart-z" && orders.has(id)) {
      orders.set(id, { id, type: "history", status: "paying" });
    }
  });
  await expect(f.operation.execute(props)).resolves.toEqual({
    orderIds: ["new-order"],
  });
  expect(Object.fromEntries(orders)).toEqual({
    history: f.source,
    "cart-z": { id: "cart-z", type: "history", status: "paying" },
    "new-order": { id: "new-order", type: "cart", status: "new" },
  });
});

it("preserves the complete cart even when its payment intent failed without an invoice", async () => {
  const f = fixture();
  const { order } = f.service.modules.ecommerce;
  const protectedCartId = f.carts[1].id;
  order.ordersToBillingModulePaymentIntents.findSelection.mockImplementation(
    async ({ params }) =>
      params.filters.and.some(
        (filter: { column: string; value: unknown }) =>
          filter.column === "orderId" && filter.value === protectedCartId,
      )
        ? [
            {
              orderId: protectedCartId,
              billingModulePaymentIntentId: "failed-intent",
            },
          ]
        : [],
  );
  await f.expectRefusal("payment attempt and cannot be replaced");
});

it.each([
  "new",
  "paid",
  "approving",
  "packaging",
  "delivering",
  "delivered",
  "completed",
  "expired",
  "requested_cancelation",
])("preserves both orders for a non-retryable %s source", async (status) => {
  const f = fixture();
  f.source.status = status;
  await f.expectRefusal("Only an unpaid history order");
});

it.each(["history", "cart-a"])(
  "rejects a shared %s order before deleting anything",
  async (orderId) => {
    const f = fixture();
    const find =
      f.service.module.subjectsToEcommerceModuleOrders.find.getMockImplementation()!;
    f.service.module.subjectsToEcommerceModuleOrders.find.mockImplementation(
      async (query) => {
        const rows = await find(query);
        if (
          query.params.filters.and.some(
            (filter) =>
              filter.column === "ecommerceModuleOrderId" &&
              filter.value === orderId,
          )
        ) {
          rows.push({
            subjectId: "another-subject",
            ecommerceModuleOrderId: orderId,
          });
        }
        return rows;
      },
    );
    await f.expectRefusal("only to the current subject");
  },
);

it("strips a retired pickup point from the new cart without changing the historical line", async () => {
  const f = fixture();
  const destination = {
    address: "Existing delivery address",
    region: "Existing region",
    pickupPointId: "other-store-point",
  };
  const source = {
    ...f.lines[0],
    offerId: "offer-a",
    destination,
    parentLineId: null,
    recurrence: "each",
    quoteVersion: "accepted-old-version",
  };
  const originalLine = structuredClone(source);
  f.service.modules.ecommerce.ordersToProducts.findSelection.mockResolvedValue([source]);
  await expect(f.operation.execute(props)).resolves.toEqual({
    orderIds: ["new-order"],
  });
  expect(f.saved.lines).toEqual([
    expect.objectContaining({
      orderId: "new-order",
      productId: originalLine.productId,
      destination: { address: destination.address, region: destination.region },
    }),
  ]);
  expect(source).toEqual(originalLine);
});
