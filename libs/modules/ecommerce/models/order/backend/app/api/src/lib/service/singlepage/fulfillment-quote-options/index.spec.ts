import { Service } from "./index";

function fixture() {
  const orders = new Map<string, any>([
    [
      "cart",
      {
        id: "cart",
        type: "cart",
        subscriptionSourceOrderId: "first",
        subscriptionSourceInvoiceId: "invoice-first",
      },
    ],
    [
      "first",
      {
        id: "first",
        type: "history",
        subscriptionPeriodInvoiceId: "invoice-first",
      },
    ],
    [
      "second",
      {
        id: "second",
        type: "history",
        subscriptionPeriodInvoiceId: "invoice-second",
        subscriptionSourceOrderId: "first",
        subscriptionSourceInvoiceId: "invoice-first",
      },
    ],
  ]);
  const product = {
    purchaseType: "subscription",
    charge: {
      role: "product",
      productId: "subscription",
      offerId: "offer",
      recurrence: "each",
    },
  };
  const delivery = {
    purchaseType: "subscription",
    charge: {
      role: "delivery",
      productId: "delivery",
      offerId: "delivery-offer",
      recurrence: "first",
    },
  };
  const snapshots = new Map<string, any[]>([
    ["first", [product, delivery]],
    ["second", [product]],
  ]);
  const invoice = jest.fn(async ({ id }) => ({
    id,
    status: "paid",
    provider: "dummy",
  }));
  const paidWalletPurchase = jest.fn();
  const intent = jest.fn(async ({ id }) => ({
    id,
    type: "one_off",
    status: "succeeded",
  }));
  const payment = jest.fn(async (props) => {
    const id = props.params.filters.and[0].value;
    return (snapshots.get(id) ?? []).map((purchaseSnapshot) => ({
      billingModulePaymentIntentId: "intent-invoice-" + id,
      purchaseSnapshot,
    }));
  });
  const lines = jest.fn(async (props) => [
    {
      id: "line-" + props.params.filters.and[0].value,
      offerId: "offer",
      productId: "subscription",
      parentLineId: null,
    },
  ]);
  const service = new Service({
    findById: async ({ id }) => orders.get(id) ?? null,
    ordersToProducts: { findSelection: lines },
    payments: { findSelection: payment },
    invoice: { findById: invoice },
    paidWalletPurchase,
    paymentIntent: { findById: intent },
    paymentIntentsToInvoices: {
      find: async (props) => [
        { paymentIntentId: "intent-" + props.params.filters.and[0].value },
      ],
    },
  } as any);
  return {
    service,
    orders,
    snapshots,
    invoice,
    intent,
    payment,
    lines,
    paidWalletPurchase,
  };
}

it.each([
  {
    title: "allows a verified renewal to omit a paid first-only delivery",
    sourceOrderId: "first",
    sourceInvoiceId: "invoice-first",
    fulfilledLineId: "line-first",
  },
  {
    title: "walks paid renewal history to the original first-only fulfillment",
    sourceOrderId: "second",
    sourceInvoiceId: "invoice-second",
    fulfilledLineId: "line-second",
  },
])("$title", async ({ sourceOrderId, sourceInvoiceId, fulfilledLineId }) => {
  const { service, orders } = fixture();
  orders.get("cart").subscriptionSourceOrderId = sourceOrderId;
  orders.get("cart").subscriptionSourceInvoiceId = sourceInvoiceId;
  expect(await service.execute({ id: "cart" })).toEqual({
    fulfilledLineIds: ["line-cart"],
  });
  expect(await service.execute({ id: sourceOrderId })).toEqual({
    fulfilledLineIds: [fulfilledLineId],
  });
});

it("uses the posted wallet subscription to omit a paid first-only delivery", async () => {
  const { service, invoice, snapshots, paidWalletPurchase } = fixture();
  invoice.mockResolvedValue({
    id: "invoice-first",
    status: "paid",
    provider: "wallet",
  });
  const lines = snapshots.get("first")!.map((snapshot) => snapshot.charge);
  const purchases = new Map<string, unknown>();
  paidWalletPurchase.mockImplementation(async (orderId, invoiceId) =>
    purchases.get(`${orderId}:${invoiceId}`),
  );
  expect(await service.execute({ id: "cart" })).toEqual({
    fulfilledLineIds: [],
  });
  purchases.set("first:invoice-first", {
    terms: { id: "intent-invoice-first", interval: "month", lines },
  });
  expect(await service.execute({ id: "cart" })).toEqual({
    fulfilledLineIds: ["line-cart"],
  });
  purchases.set("first:invoice-first", {
    terms: { id: "intent-invoice-first", lines },
  });
  expect(await service.execute({ id: "cart" })).toEqual({
    fulfilledLineIds: [],
  });
});

it("keeps ordinary carts on their configured fulfillment path", async () => {
  const { service, orders } = fixture();
  orders.set("ordinary", { id: "ordinary", type: "cart" });
  expect(await service.execute({ id: "ordinary" })).toEqual({
    fulfilledLineIds: [],
  });
});

it.each([
  "unpaid",
  "failed",
  "recurring",
  "other-product",
  "each-delivery",
  "wrong-invoice",
  "revoked",
])(
  "does not suppress fulfillment with invalid source evidence: %s",
  async (reason) => {
    const { service, orders, snapshots, invoice, intent } = fixture();
    if (reason === "unpaid") {
      invoice.mockResolvedValue({
        id: "invoice-first",
        status: "open",
        provider: "dummy",
      });
    } else if (reason === "failed") {
      intent.mockResolvedValue({
        id: "intent-invoice-first",
        type: "one_off",
        status: "failed",
      });
    } else if (reason === "recurring") {
      intent.mockResolvedValue({
        id: "intent-invoice-first",
        type: "subscription",
        status: "succeeded",
      });
    } else if (reason === "other-product") {
      snapshots.get("first")![0].charge.productId = "other";
    } else if (reason === "each-delivery") {
      snapshots.get("first")![1].charge.recurrence = "each";
    } else if (reason === "wrong-invoice") {
      orders.get("first").subscriptionPeriodInvoiceId = "different";
    } else {
      orders.get("first").subscriptionRevokedAt = new Date();
    }
    expect(await service.execute({ id: "cart" })).toEqual({
      fulfilledLineIds: [],
    });
  },
);

it("stops on cyclic renewal lineage without granting an exemption", async () => {
  const { service, orders, snapshots } = fixture();
  snapshots.set("first", [snapshots.get("first")![0]]);
  orders.get("first").subscriptionSourceOrderId = "first";
  orders.get("first").subscriptionSourceInvoiceId = "invoice-first";
  expect(await service.execute({ id: "cart" })).toEqual({
    fulfilledLineIds: [],
  });
});
