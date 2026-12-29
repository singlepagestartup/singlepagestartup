/**
 * Given authenticated provider notifications, every successful payment delegates
 * to the same atomic settlement; incomplete or forged notifications do not.
 */
import { Service as StripeConfirmation } from "./stripe-confirmation";
import { createHmac } from "node:crypto";
import { createService } from "../../bootstrap";
import { createAppAssembly } from "@sps/shared-backend-api";
import { api as invoiceApi } from "@sps/billing/models/invoice/sdk/server";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_SECRET_KEY: "fixture-secret",
  STRIPE_SECRET_KEY: "sk_test_fixture",
  CLOUDPAYMENTS_PUBLIC_ID: "fixture-public",
  CLOUDPAYMENTS_API_SECRET: "fixture-secret",
  TIPTOPPAY_PUBLIC_ID: "fixture-public",
  TIPTOPPAY_API_SECRET: "fixture-secret",
  O_X_PROCESSING_SHOP_ID: "fixture-shop",
  O_X_PROCESSING_WEBHOOK_PASSWORD: "fixture-secret",
  PAYSELECTION_RUB_SITE_ID: "fixture-site",
  PAYSELECTION_RUB_PUBLIC_KEY: "fixture-public",
  PAYSELECTION_RUB_SECRET_KEY: "fixture-secret",
  PAYSELECTION_RUB_SITE_NAME: "fixture-site-name",
  PAYSELECTION_RUB_WEBHOOK_URL: "https://fixture.invalid/webhook",
  TELEGRAM_SERVICE_BOT_TOKEN: "fixture-token",
}));
jest.mock("@sps/billing/models/invoice/sdk/server", () => ({
  api: { find: jest.fn(), findById: jest.fn(), update: jest.fn() },
}));
const mockRetrieveSession = jest.fn();
const mockRetrieveInvoice = jest.fn();
const mockRetrieveIntent = jest.fn();
jest.mock("stripe", () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({
    paymentIntents: { retrieve: mockRetrieveIntent },
    checkout: { sessions: { retrieve: mockRetrieveSession } },
    invoices: { retrieve: mockRetrieveInvoice },
    subscriptions: {
      retrieve: jest
        .fn()
        .mockResolvedValue({ metadata: { paymentIntentId: "intent-1" } }),
    },
  })),
}));

function fixture(provider: string) {
  const invoice = {
    id: "invoice-1",
    amount: 100,
    status: "open",
    provider,
    providerId: "456",
  };
  const service = createService(createAppAssembly());
  jest
    .spyOn(service.module.invoice, "find")
    .mockImplementation(async (props) => {
      const matches = props?.params?.filters?.and?.every(
        ({ column, value }) =>
          invoice[column as keyof typeof invoice] === value,
      );
      return matches ? [invoice as never] : [];
    });
  jest
    .spyOn(service.module.invoice, "findById")
    .mockImplementation(invoiceApi.findById as jest.Mock);
  const settle = jest
    .spyOn(service, "settlePayment")
    .mockResolvedValue({ ...invoice, status: "paid" } as any);
  (invoiceApi.findById as jest.Mock).mockImplementation(async ({ id }) =>
    id === invoice.id ? invoice : undefined,
  );
  return { service, settle, invoice };
}
beforeEach(() => jest.clearAllMocks());

it.each(["cloudpayments", "tiptoppay"] as const)(
  "%s delegates completed incoming payments using the original Amount",
  async (provider) => {
    const f = fixture(provider);
    const data = {
      Data: JSON.stringify({ invoiceId: f.invoice.id }),
      Status: "Completed",
      OperationType: "Payment",
      Amount: 100,
      PaymentAmount: "999.99",
      TransactionId: "provider-payment-43",
      Currency: provider === "cloudpayments" ? "RUB" : "KZT",
    };
    const rawBody = JSON.stringify(data);
    const signature = createHmac("sha256", "fixture-secret")
      .update(rawBody)
      .digest("base64");
    await expect(
      f.service[provider]({
        action: "webhook",
        data,
        rawBody,
        headers: { "content-hmac": signature, "x-content-hmac": signature },
      } as any),
    ).resolves.toEqual({ code: 0 });
    expect(f.settle).toHaveBeenCalledWith({
      invoiceId: f.invoice.id,
      provider,
      confirmation: {
        paymentId: "provider-payment-43",
        currency: data.Currency,
      },
      providerId: "456",
      amount: 100,
    });
    expect(invoiceApi.update).not.toHaveBeenCalled();
  },
);

it.each(["cloudpayments", "tiptoppay"] as const)(
  "%s rejects invalid signatures and does not settle authorization or payout",
  async (provider) => {
    const f = fixture(provider);
    for (const data of [
      { Status: "Completed", OperationType: "Payment", forged: true },
      { Status: "Authorized", OperationType: "Payment" },
      { Status: "Completed", OperationType: "CardPayout" },
    ]) {
      const payload = {
        ...data,
        Data: JSON.stringify({ invoiceId: f.invoice.id }),
        Amount: 100,
      };
      const rawBody = JSON.stringify(payload);
      const signature = createHmac("sha256", "fixture-secret")
        .update(rawBody)
        .digest("base64");
      const request = f.service[provider]({
        action: "webhook",
        data: payload,
        rawBody,
        headers: {
          "content-hmac": data.forged ? "invalid" : signature,
          "x-content-hmac": signature,
        },
      } as any);
      if (data.Status === "Authorized")
        await expect(request).resolves.toEqual({ code: 0 });
      else await expect(request).rejects.toThrow();
    }
    expect(f.settle).not.toHaveBeenCalled();
  },
);

it("Stripe waits for a paid Checkout Session, including a delayed payment", async () => {
  const f = fixture("stripe");
  const object = {
    object: "checkout.session",
    id: "456",
    status: "complete",
    payment_status: "unpaid",
    amount_total: 10000,
    currency: "usd",
    payment_intent: "pi_checkout",
  };
  mockRetrieveIntent.mockResolvedValue({
    id: "pi_checkout",
    status: "succeeded",
    currency: "usd",
    amount_received: 10000,
    latest_charge: {
      id: "ch_checkout",
      amount_captured: 10000,
      status: "succeeded",
      currency: "usd",
      payment_intent: "pi_checkout",
      balance_transaction: "txn_checkout",
    },
  });
  await f.service.stripe({
    action: "webhook",
    data: { data: { object } },
  } as any);
  expect(f.settle).not.toHaveBeenCalled();
  await f.service.stripe({
    action: "webhook",
    data: { data: { object: { ...object, payment_status: "paid" } } },
  } as any);
  expect(f.settle).toHaveBeenCalledWith({
    invoiceId: f.invoice.id,
    provider: "stripe",
    confirmedCurrency: "usd",
    confirmation: {
      paymentId: "pi_checkout",
      chargeId: "ch_checkout",
      balanceTransactionId: "txn_checkout",
      currency: "usd",
    },
    providerId: "456",
    amount: 100,
  });
  expect(invoiceApi.update).not.toHaveBeenCalled();
});

it.each([
  ["cs_test_old", "checkout.session", "open", false],
  ["cs_test_closed", "checkout.session", "expired", true],
  ["in_old", "invoice", "open", false],
  ["in_bad_debt", "invoice", "uncollectible", false],
  ["in_void", "invoice", "void", true],
])(
  "uses provider state for old Stripe invoice %s",
  async (providerId, object, status, terminal) => {
    const { service, settle, invoice } = fixture("stripe");
    const expire = jest.spyOn(service, "expireInvoice").mockResolvedValue();
    jest
      .spyOn(service.module.invoice, "findById")
      .mockImplementation(invoiceApi.findById as jest.Mock);
    const retrieve =
      object === "invoice" ? mockRetrieveInvoice : mockRetrieveSession;
    retrieve.mockResolvedValue({
      id: providerId,
      object,
      status,
      payment_status: "unpaid",
    });
    await service.checkStripeInvoice({
      ...invoice,
      providerId,
      createdAt: new Date(0),
    } as any);
    expect(retrieve).toHaveBeenCalledWith(providerId);
    expect(expire).toHaveBeenCalledTimes(terminal ? 1 : 0);
    if (terminal) {
      expect(expire).toHaveBeenCalledWith({
        invoiceId: invoice.id,
        provider: "stripe",
        providerId,
      });
    }
    expect(settle).not.toHaveBeenCalled();
  },
);
it("leaves a Stripe attempt open on an inconclusive lookup", async () => {
  const { service, invoice } = fixture("stripe");
  const expire = jest.spyOn(service, "expireInvoice");
  mockRetrieveSession.mockRejectedValueOnce(new Error("Stripe unavailable"));
  await expect(
    service.checkStripeInvoice({
      ...invoice,
      providerId: "cs_test_wait",
    } as any),
  ).rejects.toThrow("Stripe unavailable");
  expect(expire).not.toHaveBeenCalled();
});
it("0xProcessing delegates only a signed successful payment", async () => {
  const f = fixture("0xprocessing");
  const data = {
    PaymentId: "456",
    Email: "fixture@example.invalid",
    Currency: "USDT",
    AmountUSD: 100,
    Status: "Success",
  };
  const Signature = "790927fa3ba9e6c8bd7fff7b8c327228";
  await expect(
    f.service.OxProcessing({
      action: "webhook",
      data: { ...data, Signature: "invalid" },
    } as any),
  ).rejects.toThrow("Signature mismatch");
  expect(f.settle).not.toHaveBeenCalled();
  await f.service.OxProcessing({
    action: "webhook",
    data: { ...data, Status: "Insufficient", Signature },
  } as any);
  expect(f.settle).not.toHaveBeenCalled();
  await f.service.OxProcessing({
    action: "webhook",
    data: { ...data, Signature },
  } as any);
  expect(f.settle).toHaveBeenCalledWith({
    invoiceId: f.invoice.id,
    provider: "0xprocessing",
    confirmation: { paymentId: "456", currency: "USD" },
    providerId: "456",
    amount: 100,
  });
});

it("Payselection verifies its signature before invoking settlement", async () => {
  const f = fixture("payselection");
  const data = {
    OrderId: f.invoice.id,
    Event: "Payment",
    Amount: "100.00",
    Currency: "RUB",
    TransactionId: "pt-43",
  };
  const rawBody = JSON.stringify(data);
  const signature = createHmac("sha256", "fixture-secret")
    .update(`POST\nhttps://fixture.invalid/webhook\nfixture-site\n${rawBody}`)
    .digest("hex");
  const input = {
    action: "webhook",
    data,
    rawBody,
    headers: { "x-site-id": "fixture-site", "x-webhook-signature": "invalid" },
  };
  await expect(f.service.payselection(input as any)).rejects.toThrow(
    "Signature mismatch",
  );
  expect(f.settle).not.toHaveBeenCalled();
  await f.service.payselection({
    ...input,
    headers: { ...input.headers, "x-webhook-signature": signature },
  } as any);
  expect(f.settle).toHaveBeenCalledWith({
    invoiceId: f.invoice.id,
    provider: "payselection",
    confirmation: { paymentId: "pt-43", currency: "RUB" },
    providerId: "456",
    amount: 100,
  });
});

it("dummy delegates to settlement and rejects another provider", async () => {
  const f = fixture("dummy");
  await f.service.dummy({ action: "webhook", data: { id: f.invoice.id } });
  expect(f.settle).toHaveBeenCalledWith({
    invoiceId: f.invoice.id,
    provider: "dummy",
    amount: 100,
  });
  f.settle.mockClear();
  (invoiceApi.findById as jest.Mock).mockResolvedValue({
    ...f.invoice,
    provider: "stripe",
  });
  await expect(
    f.service.dummy({ action: "webhook", data: { id: f.invoice.id } }),
  ).rejects.toThrow("another payment provider");
  expect(f.settle).not.toHaveBeenCalled();
});

const cycle = {
  id: "in_cycle",
  object: "invoice",
  status: "paid",
  currency: "usd",
  amount_paid: 1520,
  amount_due: 1520,
  amount_remaining: 0,
};
const applied = (id: string, captured: number, amount: number) => ({
  id: "inpay_" + id,
  invoice: cycle.id,
  currency: "usd",
  status: "paid",
  amount_paid: amount,
  payment: {
    type: "charge",
    charge: {
      id: "ch_" + id,
      status: "succeeded",
      currency: "usd",
      amount_captured: captured,
      payment_intent: "pi_" + id,
      balance_transaction: "txn_" + id,
    },
  },
});

it("recovers every applied payment from Stripe with its own amount", async () => {
  const list = jest.fn(() =>
    (async function* () {
      yield applied("one", 2000, 1000);
      yield applied("two", 520, 520);
    })(),
  );
  const service = new StripeConfirmation({ invoicePayments: { list } } as any);
  const facts = await service.read(cycle as any);
  expect(facts.confirmation).toBeUndefined();
  expect(facts.providerPayments).toEqual([
    {
      invoicePaymentId: "inpay_one",
      paymentId: "pi_one",
      chargeId: "ch_one",
      balanceTransactionId: "txn_one",
      amount: "10",
      currency: "usd",
    },
    {
      invoicePaymentId: "inpay_two",
      paymentId: "pi_two",
      chargeId: "ch_two",
      balanceTransactionId: "txn_two",
      amount: "5.2",
      currency: "usd",
    },
  ]);
  expect(list).toHaveBeenCalledWith({
    invoice: "in_cycle",
    status: "paid",
    limit: 100,
  });
  await expect(
    service.read({ ...cycle, amount_remaining: 1 } as any),
  ).rejects.toThrow("not fully paid");
  await expect(
    service.read({ ...cycle, currency: "eur" } as any),
  ).rejects.toThrow("allocation differs");
});

it("checks captured charge amounts on legacy invoices and modern allocations", async () => {
  const service = new StripeConfirmation({} as any);
  const short = applied("short", 1100, 1520);
  await expect(
    service.read({ ...cycle, charge: short.payment.charge } as any),
  ).rejects.toThrow("charge amount differs");
  await expect(
    service.read({
      ...cycle,
      payments: { has_more: false, data: [short] },
    } as any),
  ).rejects.toThrow("exceeds its captured payment");
});

it("confirms a paid Stripe invoice covered by customer credit or paid out of band", async () => {
  const service = new StripeConfirmation({} as any);
  const credit = {
    ...cycle,
    total: 1520,
    starting_balance: -2500,
    ending_balance: -980,
    amount_paid: 0,
    amount_due: 0,
  };
  expect(StripeConfirmation.invoiceAmount(credit as any)).toBe(1520);
  for (const invoice of [
    credit,
    { ...cycle, payments: { has_more: false, data: [] } },
  ])
    await expect(service.read(invoice as any)).resolves.toEqual({
      confirmedCurrency: "usd",
    });
});
