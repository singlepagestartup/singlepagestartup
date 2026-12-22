/**
 * BDD Suite: continuing a purchase from order history.
 * Given: unsettled and paid orders, plus invoices shared across orders.
 * When: a buyer opens the history with a payment still in progress.
 * Then: only unfinished purchases allow retries and only the sole owner
 * of every linked order can resume an actionable hosted invoice.
 */
import { createModule } from "../../../module";
import { createAppAssembly } from "@sps/shared-backend-api";
import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import { Service, type IExecuteProps } from "./retryable-ids";

function history(id: string, status: string): IExecuteProps["orders"][number] {
  return {
    id,
    type: "history",
    status,
    subscriptionPeriodInvoiceId: null,
    subscriptionPeriodStartsAt: null,
    subscriptionPeriodEndsAt: null,
  };
}

// Resolve both directions from the same associations, independently of read order.
function select(rows: Record<string, string>[]) {
  return async ({
    params,
  }: {
    params: { filters: { and: { column: string; value: string[] }[] } };
  }) =>
    rows.filter((row) =>
      params.filters.and.every(({ column, value }) =>
        value.includes(row[column]),
      ),
    );
}

function setup() {
  const finds = {
    owners: jest.fn().mockResolvedValue([]),
    walletPayments: jest.fn().mockResolvedValue([]),
    reservations: jest.fn().mockResolvedValue([]),
    orderPayments: jest.fn().mockResolvedValue([]),
    paymentInvoices: jest.fn().mockResolvedValue([]),
    invoices: jest.fn().mockResolvedValue([]),
  };
  const assembly = createAppAssembly();
  const module = assembly.getOrCreate(createModule);
  const modules = assembly.getOrCreate(createModules);
  const order = modules.ecommerce.order;
  jest
    .spyOn(modules.ecommerce.ordersToBillingModuleTransactions, "find")
    .mockImplementation(finds.walletPayments);
  jest
    .spyOn(module.subjectsToEcommerceModuleOrders, "find")
    .mockImplementation(finds.owners);
  jest
    .spyOn(order.ordersToBillingModulePaymentIntents, "findSelection")
    .mockImplementation(finds.reservations);
  jest
    .spyOn(order.paymentIntent, "find")
    .mockImplementation(finds.orderPayments);
  jest
    .spyOn(modules.billing.paymentIntentsToInvoices, "find")
    .mockImplementation(finds.paymentInvoices);
  jest
    .spyOn(modules.billing.invoice, "find")
    .mockImplementation(finds.invoices);
  return {
    service: new Service({ module, modules }),
    finds,
  };
}

describe("retrying payment from order history", () => {
  it("excludes carts, billed periods and fulfilled orders from retries", async () => {
    const { service } = setup();
    const orders = [
      { ...history("cart", "new"), type: "cart" },
      history("fulfilled", "completed"),
      history("paid", "paid"),
      history("expired subscription", "expired"),
      {
        ...history("frozen", "canceled"),
        subscriptionPeriodInvoiceId: "prior invoice",
      },
    ];
    expect(await service.execute({ orders })).toEqual(new Set());
  });

  it("prevents another charge after wallet, invoice or payment settlement even while order status lags", async () => {
    const { service, finds } = setup();
    const orders = [
      history("no attempt", "canceling"),
      history("pending", "paying"),
      history("rejected", "failed"),
      history("settled", "paying"),
      history("paid invoice", "canceled"),
      history("wallet purchase", "paying"),
    ];
    finds.walletPayments.mockResolvedValue([{ orderId: "wallet purchase" }]);
    finds.reservations.mockResolvedValue([
      { orderId: "pending", billingModulePaymentIntentId: "open" },
      { orderId: "rejected", billingModulePaymentIntentId: "declined" },
      { orderId: "settled", billingModulePaymentIntentId: "success" },
      {
        orderId: "paid invoice",
        billingModulePaymentIntentId: "not reconciled",
      },
    ]);
    finds.orderPayments.mockResolvedValue([
      { id: "success", status: "succeeded" },
    ]);
    finds.paymentInvoices.mockResolvedValue([
      { paymentIntentId: "open", invoiceId: "unpaid" },
      { paymentIntentId: "not reconciled", invoiceId: "confirmed" },
    ]);
    finds.invoices.mockResolvedValue([{ id: "confirmed", status: "paid" }]);
    expect(await service.execute({ orders })).toEqual(
      new Set(["no attempt", "pending", "rejected"]),
    );
  });
});

describe("continuing an existing hosted invoice", () => {
  const url = "https://checkout.example/session";
  function attempt({
    invoiceStatus = "open",
    intentStatus = "requires_payment_method",
    orderStatus = "paying",
    provider = "stripe",
    paymentUrl = url,
    otherOwner = false,
    foreignOrder = false,
    orphanIntent = false,
    secondInvoice = false,
  } = {}) {
    const { service, finds } = setup();
    const order = history("mine", orderStatus);
    const orderIntent = {
      orderId: order.id,
      billingModulePaymentIntentId: "intent",
    };
    const link = { paymentIntentId: "intent", invoiceId: "invoice" };
    finds.reservations.mockImplementation(
      select(
        foreignOrder
          ? [orderIntent, { ...orderIntent, orderId: "outside" }]
          : [orderIntent],
      ),
    );
    finds.orderPayments.mockResolvedValue([
      { id: "intent", status: intentStatus },
    ]);
    const invoice = {
      id: "invoice",
      status: invoiceStatus,
      paymentUrl,
      provider,
    };
    const invoiceLinks = secondInvoice
      ? [link, { ...link, invoiceId: "second" }]
      : [link];
    finds.invoices.mockResolvedValue(
      secondInvoice
        ? [invoice, { ...invoice, id: "second", paymentUrl: url + "/2" }]
        : [invoice],
    );
    finds.paymentInvoices.mockImplementation(
      select(
        orphanIntent
          ? [...invoiceLinks, { ...link, paymentIntentId: "orphan" }]
          : invoiceLinks,
      ),
    );
    const owner = { subjectId: "subject", ecommerceModuleOrderId: order.id };
    finds.owners.mockResolvedValue(
      otherOwner ? [owner, { ...owner, subjectId: "other" }] : [owner],
    );
    return service.purchasePayments({ subjectId: "subject", orders: [order] });
  }
  it("shows a single invoice shared by two pending orders of the same subject", async () => {
    const { service, finds } = setup();
    const orders = ["first", "second"].map((id) => history(id, "paying"));
    const orderIntents = orders.map(({ id }) => ({
      orderId: id,
      billingModulePaymentIntentId: id + "-intent",
    }));
    const links = orderIntents.map((link) => ({
      paymentIntentId: link.billingModulePaymentIntentId,
      invoiceId: "shared",
    }));
    finds.reservations.mockResolvedValue(orderIntents);
    finds.orderPayments.mockResolvedValue(
      links.map((link) => ({
        id: link.paymentIntentId,
        status: "requires_payment_method",
      })),
    );
    finds.paymentInvoices.mockResolvedValue(links);
    finds.invoices.mockResolvedValue([
      { id: "shared", status: "open", provider: "stripe", paymentUrl: url },
    ]);
    finds.owners.mockResolvedValue(
      orders.map(({ id }) => ({
        subjectId: "subject",
        ecommerceModuleOrderId: id,
      })),
    );
    const actions = await service.purchasePayments({
      subjectId: "subject",
      orders,
    });
    expect([...actions.paymentUrls]).toEqual([
      ["first", url],
      ["second", url],
    ]);
  });

  it.each([
    "requires_payment_method",
    "requires_action",
    "requires_confirmation",
  ])(
    "resumes the same invoice while the customer can act (%s)",
    async (intentStatus) => {
      const actions = await attempt({ intentStatus });
      expect(actions.paymentUrls.get("mine")).toBe(url);
      expect(actions.retryableIds.has("mine")).toBe(true);
    },
  );
  it.each([
    { invoiceStatus: "paid" },
    { invoiceStatus: "void" },
    { invoiceStatus: "draft" },
    { invoiceStatus: "uncollectible" },
    { intentStatus: "succeeded" },
    { intentStatus: "processing" },
    { intentStatus: "requires_capture" },
    { intentStatus: "canceled" },
    { intentStatus: "failed" },
    { orderStatus: "paid" },
    { orderStatus: "requested_cancelation" },
    { provider: "dummy" },
    { provider: "" },
    { paymentUrl: "" },
    { paymentUrl: "about:blank" },
    { otherOwner: true },
    { foreignOrder: true },
    { orphanIntent: true },
    { secondInvoice: true },
  ])("omits the payment link for %j", async (overrides) => {
    expect((await attempt(overrides)).paymentUrls.size).toBe(0);
  });
});
