/**
 * BDD Suite: atomic settlement for every billing provider with PostgreSQL.
 * Given: isolated Payment Intents, provider Invoices and relations.
 * When: duplicate callbacks race, payment details disagree or a write fails.
 * Then: one settlement commits, mismatches write nothing and failure is retryable without partial payment state.
 */
import { purgeFixture } from "../../../../../../../../../../../../../tools/testing/purge-fixture";
import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { Table as Wallet } from "@sps/billing/models/wallet/backend/repository/database";
import { Table as Balance } from "@sps/billing/relations/wallets-to-currencies/backend/repository/database";
import { createServices } from "@sps/billing/backend/app/api/src/lib/services";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as InvoiceTransactions } from "@sps/billing/relations/invoices-to-transactions/backend/repository/database";
import {
  getDrizzle,
  getPostgresClient,
} from "@sps/shared-backend-database-config";
import type { Service as IntentService } from "../index";
import { createService as createInvoiceLinks } from "@sps/billing/relations/payment-intents-to-invoices/backend/app/api/src/lib/bootstrap";
import { createService } from "../../../bootstrap";
import {
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Service as Settlement } from "../../startup/paykeeper-settlement";
import type { IExecuteProps } from "../paykeeper-settlement";
import { providerMinorUnits } from "@sps/backend-utils";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  STRIPE_SECRET_KEY: "sk_test_fixture",
}));
let mockSubscriptionIntentId: string;
jest.mock("stripe", () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({
    subscriptions: {
      retrieve: jest.fn(async () => ({
        id: "sub_fixture",
        metadata: { paymentIntentId: mockSubscriptionIntentId },
      })),
    },
  })),
}));

const removals: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  jest.restoreAllMocks();
  for (const remove of removals.splice(0).reverse()) await remove();
});
afterAll(async () => {
  await getPostgresClient().end();
});

async function removeInvoice(
  invoices: IntentService["module"]["invoice"],
  invoiceId: string,
) {
  const db = getDrizzle({});
  const links = await db
    .select()
    .from(InvoiceTransactions)
    .where(eq(InvoiceTransactions.invoiceId, invoiceId));
  await db.delete(Transaction).where(
    inArray(
      Transaction.id,
      links.map((row) => row.transactionId),
    ),
  );
  await purgeFixture(invoices.repository, invoiceId);
}

async function fixture(provider = "paykeeper", amount = 100) {
  const assembly = createAppAssembly();
  const service = createService(assembly);
  const { invoice: invoices, paymentIntentsToInvoices: relations } =
    service.module;
  const slug =
    provider === "paykeeper"
      ? "rub"
      : provider === "telegram-star"
        ? "telegram-star"
        : "usd";
  const [currency] = await service.module.currency.find({
    params: {
      filters: { and: [{ column: "slug", method: "eq", value: slug }] },
    },
  });
  const intent = await service.create({ data: { amount } as any });
  removals.push(() => purgeFixture(service.repository, intent.id));
  await service.module.paymentIntentsToCurrencies.create({
    data: { paymentIntentId: intent.id, currencyId: currency.id },
  });
  const invoice = await invoices.create({
    data: {
      amount,
      status: "open",
      provider,
      providerId: "456",
    } as any,
  });
  removals.push(() => removeInvoice(invoices, invoice.id));
  const link = await relations.create({
    data: { paymentIntentId: intent.id, invoiceId: invoice.id } as any,
  });
  removals.push(() => purgeFixture(relations.repository, link.id));
  const props: IExecuteProps = {
    event: {
      id: "301",
      orderid: intent.id,
      clientid: "",
      amountInMinorUnits: 10000,
      acknowledgment: "OK test",
    },
    invoiceId: invoice.id,
    providerId: "456",
    providerInvoice: {
      id: "456",
      status: "paid",
      orderid: intent.id,
      paymentid: "301",
      clientid: "",
      pay_amount: "100.00",
    } as any,
  };
  const settlement = new Settlement(service);
  return {
    service,
    currencyId: currency.id,
    invoices,
    settlement,
    props,
    intent,
    invoice,
  };
}

it.each([
  { paymentid: "999" },
  { pay_amount: "100.99" },
  { orderid: randomUUID() },
  { clientid: "foreign-client" },
  { id: "another-invoice" },
  { status: "sent" },
])(
  "refuses mismatched provider confirmation (%p) without writes",
  async (change) => {
    const f = await fixture();
    await expect(
      f.settlement.execute({
        ...f.props,
        providerInvoice: { ...f.props.providerInvoice, ...change } as any,
      }),
    ).rejects.toThrow();
    expect((await f.invoices.findById({ id: f.invoice.id }))?.status).toBe(
      "open",
    );
    expect((await f.service.findById({ id: f.intent.id }))?.status).toBe(
      "requires_payment_method",
    );
  },
);

it("settles an exact three-place amount through dummy when PayKeeper cannot represent it", async () => {
  const currency = { slug: "bhd", minorUnitDigits: 3 };
  const f = await fixture("dummy", 1.005);
  expect(() =>
    providerMinorUnits(
      "1.005",
      f.service.paymentProviderPrecision("paykeeper", currency),
    ),
  ).toThrow();
  expect(
    providerMinorUnits(
      "1.005",
      f.service.paymentProviderPrecision("dummy", currency),
    ),
  ).toBe(1005);
  await f.service.settlePayment({
    invoiceId: f.invoice.id,
    provider: "dummy",
    amount: 1.005,
  });
  expect((await f.invoices.findById({ id: f.invoice.id }))?.amount).toBe(1.005);
  expect((await f.service.findById({ id: f.intent.id }))?.status).toBe(
    "succeeded",
  );
});

const providers = [
  "paykeeper",
  "stripe",
  "cloudpayments",
  "tiptoppay",
  "0xprocessing",
  "payselection",
  "telegram-star",
  "dummy",
];

async function paymentLinks(service: IntentService, invoiceId: string) {
  return service.module.invoicesToTransactions.find({
    params: {
      filters: {
        and: [{ column: "invoiceId", method: "eq", value: invoiceId }],
      },
    },
  });
}

async function expectPostedPayment(
  service: IntentService,
  f: Awaited<ReturnType<typeof fixture>>,
  provider: string,
  confirmation?: string,
) {
  const links = await paymentLinks(service, f.invoice.id);
  expect(links).toHaveLength(1);
  expect(links[0].variant).toBe("payment");
  const payment = await service.module.transaction.findByIdReceipt({
    id: links[0].transactionId,
  });
  expect(payment).toMatchObject({
    kind: "payment",
    state: "posted",
    provider,
    currencyId: f.currencyId,
    amount: "100.000000000000000000",
  });
  expect(payment?.providerConfirmation).toBe(confirmation);
  return { links, payment };
}

describe.each(providers)("Atomic settlement for %s", (provider) => {
  const entries =
    provider === "paykeeper"
      ? ["settlePayment", "callback"]
      : ["settlePayment"];
  it.each(entries)(
    "commits once across independent concurrent consumers and repeated delivery (%s)",
    async (entry) => {
      const f = await fixture(provider);
      const other = createService(createAppAssembly());
      const input = {
        invoiceId: f.invoice.id,
        provider,
        providerId: "456",
        amount: 100,
      };
      const otherSettlement = new Settlement(other);
      const first = () =>
        entry === "callback"
          ? f.settlement.execute(f.props)
          : f.service.settlePayment(input);
      const second = () =>
        entry === "callback"
          ? otherSettlement.execute(f.props)
          : other.settlePayment(input);

      expect(await f.invoices.findById({ id: f.invoice.id })).toMatchObject({
        status: "open",
      });
      expect(await f.service.findById({ id: f.intent.id })).toMatchObject({
        status: "requires_payment_method",
      });
      expect(await paymentLinks(other, f.invoice.id)).toEqual([]);

      const deliveries = await Promise.all([
        first(),
        second(),
        first(),
        second(),
      ]);
      const paid = await f.invoices.findById({ id: f.invoice.id });
      const succeeded = await f.service.findById({ id: f.intent.id });
      expect(paid?.status).toBe("paid");
      expect(succeeded?.status).toBe("succeeded");
      if (entry === "settlePayment") {
        for (const delivery of deliveries) {
          expect(delivery).toMatchObject({
            id: f.invoice.id,
            status: "paid",
            updatedAt: paid?.updatedAt,
          });
        }
      }
      const { links, payment } = await expectPostedPayment(
        other,
        f,
        provider,
        entry === "callback" ? f.props.event.id : undefined,
      );

      await second();
      expect(await f.invoices.findById({ id: f.invoice.id })).toMatchObject({
        status: "paid",
        updatedAt: paid?.updatedAt,
      });
      expect(await f.service.findById({ id: f.intent.id })).toMatchObject({
        status: "succeeded",
        updatedAt: succeeded?.updatedAt,
      });
      expect(await paymentLinks(other, f.invoice.id)).toEqual(links);
      expect(
        await other.module.transaction.findByIdReceipt({
          id: links[0].transactionId,
        }),
      ).toEqual(payment);
    },
  );

  it.each(entries)(
    "rolls back both records on a write failure and allows retry (%s)",
    async (entry) => {
      const f = await fixture(provider);
      const fail = jest
        .spyOn(f.service, "update")
        .mockRejectedValueOnce(new Error("fixture write failure"));
      const input = { invoiceId: f.invoice.id, provider, amount: 100 };
      const settle = () =>
        entry === "callback"
          ? f.settlement.execute(f.props)
          : f.service.settlePayment(input);

      await expect(settle()).rejects.toThrow("fixture write failure");
      expect((await f.invoices.findById({ id: f.invoice.id }))?.status).toBe(
        "open",
      );
      expect((await f.service.findById({ id: f.intent.id }))?.status).toBe(
        "requires_payment_method",
      );
      expect(await paymentLinks(f.service, f.invoice.id)).toEqual([]);

      fail.mockRestore();
      await settle();
      expect((await f.invoices.findById({ id: f.invoice.id }))?.status).toBe(
        "paid",
      );
      expect((await f.service.findById({ id: f.intent.id }))?.status).toBe(
        "succeeded",
      );
      await expectPostedPayment(
        f.service,
        f,
        provider,
        entry === "callback" ? f.props.event.id : undefined,
      );
    },
  );

  it.each(entries)(
    "rejects invalid settlement or cancellation without writes (%s)",
    async (entry) => {
      const f = await fixture(provider);
      const input = {
        invoiceId: f.invoice.id,
        provider,
        providerId: "456",
        amount: 100,
      };
      const expectUnchanged = async (status: string) => {
        expect(await f.invoices.findById({ id: f.invoice.id })).toMatchObject({
          status: "open",
          provider,
          providerId: "456",
          amount: 100,
        });
        expect(await f.service.findById({ id: f.intent.id })).toMatchObject({
          status,
          amount: 100,
        });
        expect(await paymentLinks(f.service, f.invoice.id)).toEqual([]);
      };

      if (entry === "settlePayment") {
        for (const { change, error } of [
          {
            change: { provider: "foreign" },
            error: "Invoice belongs to another payment provider",
          },
          {
            change: { providerId: "other" },
            error: "Invoice provider ID changed",
          },
          {
            change: { amount: 101 },
            error: "Payment amount does not match the invoice",
          },
          {
            change: { amount: 100.99 },
            error: "Payment amount does not match the invoice",
          },
        ]) {
          await expect(
            f.service.settlePayment({ ...input, ...change }),
          ).rejects.toThrow(error);
          await expectUnchanged("requires_payment_method");
        }
      }

      await f.service.update({
        id: f.intent.id,
        data: { ...f.intent, status: "canceled" },
      });
      await expect(
        entry === "callback"
          ? f.settlement.execute(f.props)
          : f.service.settlePayment(input),
      ).rejects.toThrow("Conflict error. Payment was canceled");
      await expectUnchanged("canceled");
    },
  );

  it("does not allow expiry to overwrite payment, including concurrent expiry", async () => {
    const f = await fixture(provider);
    const input = { invoiceId: f.invoice.id, provider, amount: 100 };
    const expiry = {
      invoiceId: f.invoice.id,
      provider,
      expiresBefore: new Date(Date.now() + 1000),
    };
    await Promise.all([
      f.service.settlePayment(input),
      f.service.expireInvoice(expiry),
    ]);
    await f.service.expireInvoice(expiry);
    expect((await f.invoices.findById({ id: f.invoice.id }))?.status).toBe(
      "paid",
    );
    expect((await f.service.findById({ id: f.intent.id }))?.status).toBe(
      "succeeded",
    );
  });
});

it("keeps the intent payable until its last open invoice expires", async () => {
  const f = await fixture("cloudpayments");
  const second = await f.invoices.create({
    data: { provider: "dummy", amount: 100, status: "open" },
  });
  removals.push(() => removeInvoice(f.invoices, second.id));
  const relations = f.service.module.paymentIntentsToInvoices;
  const link = await relations.create({
    data: { paymentIntentId: f.intent.id, invoiceId: second.id },
  });
  const relationStore = createInvoiceLinks(createAppAssembly());
  removals.push(() => purgeFixture(relationStore.repository, link.id));

  const expiresBefore = new Date(Date.now() + 1000);
  await f.service.expireInvoice({
    invoiceId: f.invoice.id,
    provider: "cloudpayments",
    expiresBefore,
  });
  expect((await f.invoices.findById({ id: f.invoice.id }))?.status).toBe(
    "failed",
  );
  expect((await f.service.findById({ id: f.intent.id }))?.status).toBe(
    f.intent.status,
  );

  await f.service.expireInvoice({
    invoiceId: second.id,
    provider: "dummy",
    expiresBefore,
  });
  expect((await f.service.findById({ id: f.intent.id }))?.status).toBe(
    "failed",
  );
});

it("keeps zero-amount dummy settlement atomic and idempotent", async () => {
  const f = await fixture("dummy", 0);
  await Promise.all(
    Array.from({ length: 4 }, () =>
      f.service.settlePayment({
        invoiceId: f.invoice.id,
        provider: "dummy",
        amount: 0,
      }),
    ),
  );
  expect((await f.invoices.findById({ id: f.invoice.id }))?.status).toBe(
    "paid",
  );
  expect((await f.service.findById({ id: f.intent.id }))?.status).toBe(
    "succeeded",
  );
});

it("creates one paid invoice when a free checkout is submitted twice", async () => {
  const f = await fixture("paykeeper", 0);
  const links = createInvoiceLinks(createAppAssembly());
  try {
    const results = await Promise.all([
      f.service.settleFreePayment(f.intent.id, "stripe"),
      f.service.settleFreePayment(f.intent.id, "stripe"),
    ]);
    expect(results.map((intent) => intent?.status)).toEqual([
      "succeeded",
      "succeeded",
    ]);
    const relations = await links.find({
      params: {
        filters: {
          and: [
            { column: "paymentIntentId", method: "eq", value: f.intent.id },
          ],
        },
      },
    });
    const created = relations.filter((link) => link.invoiceId !== f.invoice.id);
    expect(created).toHaveLength(1);
    expect(
      await f.invoices.findById({ id: created[0].invoiceId }),
    ).toMatchObject({
      amount: 0,
      provider: "stripe",
      status: "paid",
    });
  } finally {
    const relations = await links.find({
      params: {
        filters: {
          and: [
            { column: "paymentIntentId", method: "eq", value: f.intent.id },
          ],
        },
      },
    });
    for (const link of relations) {
      if (link.invoiceId !== f.invoice.id) {
        await purgeFixture(links.repository, link.id);
        await removeInvoice(f.invoices, link.invoiceId);
      }
    }
  }
});

it("settles overlapping invoices sharing an intent without deadlocks or duplicate payments", async () => {
  const f = await fixture("dummy");
  const secondInvoice = await f.invoices.create({
    data: { amount: 100, provider: "dummy", status: "open" } as any,
  });
  removals.push(() => removeInvoice(f.invoices, secondInvoice.id));
  const relation = createInvoiceLinks(createAppAssembly());
  const link = await relation.create({
    data: { paymentIntentId: f.intent.id, invoiceId: secondInvoice.id } as any,
  });
  removals.push(() => purgeFixture(relation.repository, link.id));
  await Promise.all(
    [f.invoice.id, secondInvoice.id].map((invoiceId) =>
      f.service.settlePayment({ invoiceId, provider: "dummy", amount: 100 }),
    ),
  );
  expect((await f.invoices.findById({ id: f.invoice.id }))?.status).toBe(
    "paid",
  );
  expect((await f.invoices.findById({ id: secondInvoice.id }))?.status).toBe(
    "paid",
  );
  expect((await f.service.findById({ id: f.intent.id }))?.status).toBe(
    "succeeded",
  );
  const first = await expectPostedPayment(f.service, f, "dummy");
  const second = await expectPostedPayment(
    f.service,
    { ...f, invoice: secondInvoice },
    "dummy",
  );
  expect(first.links[0].transactionId).not.toBe(second.links[0].transactionId);
});

it("does not reuse an already allocated invoice amount on a retry", async () => {
  const f = await fixture("dummy");
  const secondIntent = await f.service.create({ data: { amount: 100 } as any });
  removals.push(() => purgeFixture(f.service.repository, secondIntent.id));
  await f.service.settlePayment({
    invoiceId: f.invoice.id,
    provider: "dummy",
    amount: 100,
  });
  const relations = createInvoiceLinks(createAppAssembly());
  const link = await relations.create({
    data: { paymentIntentId: secondIntent.id, invoiceId: f.invoice.id } as any,
  });
  removals.push(() => purgeFixture(relations.repository, link.id));
  await expect(
    f.service.settlePayment({
      invoiceId: f.invoice.id,
      provider: "dummy",
      amount: 100,
    }),
  ).rejects.toThrow("does not cover");
  expect((await f.service.findById({ id: secondIntent.id }))?.status).toBe(
    "requires_payment_method",
  );
});

it("does not replace the Telegram charge on a concurrent different-charge delivery", async () => {
  const f = await fixture("telegram-star");
  await f.invoices.update({
    id: f.invoice.id,
    data: { ...f.invoice, providerId: null },
  });
  const input = {
    invoiceId: f.invoice.id,
    provider: "telegram-star",
    amount: 100,
  };
  const chargeIds = ["charge-a", "charge-b"];
  const results = await Promise.allSettled(
    chargeIds.map((settledProviderId) =>
      f.service.settlePayment({ ...input, settledProviderId }),
    ),
  );
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
  const winningCharge =
    chargeIds[results.findIndex((r) => r.status === "fulfilled")];
  const rejectedCharge =
    chargeIds[results.findIndex((r) => r.status === "rejected")];
  expect(await f.invoices.findById({ id: f.invoice.id })).toMatchObject({
    status: "paid",
    providerId: winningCharge,
  });
  const { links } = await expectPostedPayment(f.service, f, input.provider);

  await expect(
    f.service.settlePayment({ ...input, settledProviderId: rejectedCharge }),
  ).rejects.toThrow("already associated with another payment");
  expect(await f.invoices.findById({ id: f.invoice.id })).toMatchObject({
    status: "paid",
    providerId: winningCharge,
  });
  expect(await paymentLinks(f.service, f.invoice.id)).toEqual(links);
});

it("settles one invoice covering multiple intents in a stable lock order", async () => {
  const f = await fixture("dummy", 100);
  await f.service.update({
    id: f.intent.id,
    data: { ...f.intent, amount: 40 },
  });
  const other = await f.service.create({ data: { amount: 60 } as any });
  await f.service.module.paymentIntentsToCurrencies.create({
    data: { paymentIntentId: other.id, currencyId: f.currencyId },
  });
  removals.push(() => purgeFixture(f.service.repository, other.id));
  const relations = createInvoiceLinks(createAppAssembly());
  const link = await relations.create({
    data: { paymentIntentId: other.id, invoiceId: f.invoice.id } as any,
  });
  removals.push(() => purgeFixture(relations.repository, link.id));
  const input = { invoiceId: f.invoice.id, provider: "dummy", amount: 100 };
  await Promise.all([
    f.service.settlePayment(input),
    f.service.settlePayment(input),
  ]);
  expect((await f.service.findById({ id: f.intent.id }))?.status).toBe(
    "succeeded",
  );
  expect((await f.service.findById({ id: other.id }))?.status).toBe(
    "succeeded",
  );
});

function stripePayment(id: string) {
  return {
    id: "pi_" + id,
    currency: "usd",
    status: "succeeded",
    amount_received: 10000,
    latest_charge: {
      id: "ch_" + id,
      amount_captured: 10000,
      payment_intent: "pi_" + id,
      status: "succeeded",
      currency: "usd",
      balance_transaction: "txn_" + id,
    },
  };
}

it("closes a completed Stripe checkout page while the asynchronous payment can still settle", async () => {
  const f = await fixture("stripe");
  const providerId = "cs_test_" + randomUUID();
  const pending = await f.invoices.update({
    id: f.invoice.id,
    data: {
      ...f.invoice,
      providerId,
      paymentUrl: "https://checkout.example/session",
    },
  });
  expect(pending).toBeTruthy();
  const object = {
    object: "checkout.session",
    id: providerId,
    status: "complete",
    payment_status: "unpaid",
    amount_total: 10000,
    currency: "usd",
    payment_intent: stripePayment(providerId),
  };
  await f.service.stripe({
    action: "webhook",
    data: { data: { object } },
  } as any);
  expect(await f.invoices.findById({ id: f.invoice.id })).toMatchObject({
    status: "open",
    paymentUrl: "",
  });
  await f.service.expireInvoice({
    invoiceId: f.invoice.id,
    provider: "stripe",
    expiresBefore: new Date(Date.now() + 1000),
  });
  expect((await f.invoices.findById({ id: f.invoice.id }))?.status).toBe(
    "open",
  );
  await f.service.stripe({
    action: "webhook",
    data: { data: { object: { ...object, payment_status: "paid" } } },
  } as any);
  expect((await f.service.findById({ id: f.intent.id }))?.status).toBe(
    "succeeded",
  );
});

it.each(["split", "credit", "out-of-band"])(
  "records a fully paid %s Stripe invoice without inventing a singular charge",
  async (method) => {
    const f = await fixture("stripe");
    const remoteId = "in_" + randomUUID();
    await f.invoices.update({
      id: f.invoice.id,
      data: { providerId: remoteId },
    });
    const remote = {
      id: remoteId,
      object: "invoice",
      status: "paid",
      currency: "usd",
      total: 10000,
      amount_due: 10000,
      amount_paid: 10000,
      amount_remaining: 0,
      ...(method === "credit" && {
        amount_due: 0,
        amount_paid: 0,
        starting_balance: -15000,
        ending_balance: -5000,
      }),
      payments: {
        has_more: false,
        data:
          method === "split"
            ? [4000, 6000].map((amount, index) => ({
                id: "inpay_" + remoteId + index,
                invoice: remoteId,
                status: "paid",
                currency: "usd",
                amount_paid: amount,
                payment: {
                  type: "charge",
                  charge: {
                    id: "ch_" + remoteId + index,
                    status: "succeeded",
                    currency: "usd",
                    amount_captured: index === 0 ? 12000 : amount,
                    payment_intent: "pi_" + remoteId + index,
                    balance_transaction: "txn_" + remoteId + index,
                  },
                },
              }))
            : [],
      },
    };
    for (let replay = 0; replay < 2; replay++)
      await f.service.settleStripeSubscriptionInvoice(
        remote as any,
        f.intent.id,
        false,
      );
    const links = await f.service.module.invoicesToTransactions.find({
      params: {
        filters: {
          and: [{ column: "invoiceId", method: "eq", value: f.invoice.id }],
        },
      },
    });
    expect(links.filter((link) => link.variant === "payment")).toHaveLength(1);
    const amounts: number[] = [];
    for (const link of links) {
      const record = await f.service.module.transaction.findByIdReceipt({
        id: link.transactionId,
      });
      if (link.variant === "payment") {
        expect(record?.providerConfirmation).toBeFalsy();
        expect(Number(record?.amount)).toBe(100);
      } else {
        expect(record?.providerInvoicePaymentId).toMatch(/^inpay_/);
        expect(record?.providerChargeId).toMatch(/^ch_/);
        amounts.push(Number(record?.amount));
      }
    }
    expect(amounts.sort()).toEqual(method === "split" ? [40, 60] : []);
    expect((await f.service.findById({ id: f.intent.id }))?.status).toBe(
      "succeeded",
    );
  },
);

it("creates and settles the initial Stripe subscription invoice once across concurrent webhook deliveries", async () => {
  const f = await fixture("stripe");
  mockSubscriptionIntentId = f.intent.id;
  const providerId = "in_fixture_" + randomUUID();
  const relation = createInvoiceLinks(createAppAssembly());
  const event = {
    data: {
      object: {
        object: "invoice",
        id: providerId,
        subscription: "sub_fixture",
        billing_reason: "subscription_create",
        currency: "usd",
        status: "paid",
        amount_due: 10000,
        amount_paid: 10000,
        payment_intent: stripePayment(providerId),
      },
    },
  };
  try {
    const write = jest.spyOn(f.service, "update");
    await Promise.all(
      Array.from({ length: 4 }, () =>
        f.service.stripe({ action: "webhook", data: event } as any),
      ),
    );
    const rows = await f.invoices.find({
      params: {
        filters: {
          and: [{ column: "providerId", method: "eq", value: providerId }],
        },
      },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("paid");
    const links = await relation.find({
      params: {
        filters: {
          and: [{ column: "invoiceId", method: "eq", value: rows[0].id }],
        },
      },
    });
    expect(links).toHaveLength(1);
    expect(write).toHaveBeenCalledTimes(1);
    // An older pending event must not downgrade a committed payment.
    await f.service.stripe({
      action: "webhook",
      data: { data: { object: { ...event.data.object, status: "open" } } },
    } as any);
    expect((await f.invoices.findById({ id: rows[0].id }))?.status).toBe(
      "paid",
    );
  } finally {
    const rows = await f.invoices.find({
      params: {
        filters: {
          and: [{ column: "providerId", method: "eq", value: providerId }],
        },
      },
    });
    for (const row of rows) {
      const links = await relation.find({
        params: {
          filters: {
            and: [{ column: "invoiceId", method: "eq", value: row.id }],
          },
        },
      });
      for (const link of links)
        await purgeFixture(relation.repository, link.id);
      await removeInvoice(f.invoices, row.id);
    }
  }
});

it("adopts a prepared renewal invoice atomically and serializes duplicate provider deliveries", async () => {
  const f = await fixture("stripe");
  mockSubscriptionIntentId = f.intent.id;
  const next = await f.service.create({
    data: { amount: 100, type: "subscription" } as any,
  });
  await f.service.module.paymentIntentsToCurrencies.create({
    data: { paymentIntentId: next.id, currencyId: f.currencyId },
  });
  removals.push(() => purgeFixture(f.service.repository, next.id));
  const draft = await f.invoices.create({
    data: { amount: 100, status: "draft", provider: "stripe" } as any,
  });
  removals.push(() => removeInvoice(f.invoices, draft.id));
  const relation = createInvoiceLinks(createAppAssembly());
  const link = await relation.create({
    data: { paymentIntentId: next.id, invoiceId: draft.id } as any,
  });
  removals.push(() => purgeFixture(relation.repository, link.id));
  const providerId = "in_period_" + randomUUID();
  const event = {
    action: "webhook",
    data: {
      data: {
        object: {
          id: providerId,
          object: "invoice",
          subscription: "sub_fixture",
          status: "paid",
          billing_reason: "subscription_cycle",
          currency: "usd",
          amount_due: 10000,
          amount_paid: 10000,
          payment_intent: stripePayment(providerId),
          lines: {
            data: [
              {
                currency: "usd",
                parent: {
                  subscription_item_details: {
                    subscription: "sub_fixture",
                    proration: false,
                  },
                },
                period: { start: 1704067200, end: 1706745600 },
              },
            ],
            has_more: false,
          },
        },
      },
    },
  };
  const write = jest
    .spyOn(f.service, "update")
    .mockRejectedValueOnce(new Error("fixture settlement failure"));
  await expect(
    f.service.settleStripeSubscriptionInvoice(
      event.data.data.object as any,
      next.id,
      true,
    ),
  ).rejects.toThrow("fixture settlement failure");
  expect(await f.invoices.findById({ id: draft.id })).toMatchObject({
    status: "draft",
    providerId: null,
  });
  expect((await f.service.findById({ id: next.id }))?.status).toBe(
    "requires_payment_method",
  );
  write.mockRestore();
  await Promise.all(
    Array.from({ length: 4 }, () =>
      f.service.settleStripeSubscriptionInvoice(
        event.data.data.object as any,
        next.id,
        true,
      ),
    ),
  );
  const recorded = await f.invoices.find({
    params: {
      filters: {
        and: [{ column: "providerId", method: "eq", value: providerId }],
      },
    },
  });
  expect(recorded).toHaveLength(1);
  expect(recorded[0]).toMatchObject({ id: draft.id, status: "paid" });
  expect((await f.service.findById({ id: next.id }))?.status).toBe("succeeded");
  expect((await f.service.findById({ id: f.intent.id }))?.status).toBe(
    "requires_payment_method",
  );
  const linked = await relation.find({
    params: {
      filters: {
        and: [{ column: "invoiceId", method: "eq", value: draft.id }],
      },
    },
  });
  expect(linked).toHaveLength(1);
  expect(linked[0].paymentIntentId).toBe(next.id);
});

it("does not expire an orphan that acquired a relation before the lock was taken", async () => {
  const f = await fixture("dummy");
  await f.service.failUninitializedPaymentIntent(
    f.intent.id,
    new Date(Date.now() + 1000),
  );
  expect((await f.service.findById({ id: f.intent.id }))?.status).toBe(
    "requires_payment_method",
  );
  await f.service.settlePayment({
    invoiceId: f.invoice.id,
    provider: "dummy",
    amount: 100,
  });
  await f.service.failUninitializedPaymentIntent(
    f.intent.id,
    new Date(Date.now() + 1000),
  );
  expect((await f.service.findById({ id: f.intent.id }))?.status).toBe(
    "succeeded",
  );
});

it("keeps an unknown payment open through cleanup and records one late confirmation", async () => {
  const f = await fixture("cloudpayments");
  const [currency] = await f.service.module.currency.find({
    params: {
      filters: { and: [{ column: "slug", method: "eq", value: "usd" }] },
    },
  });
  const intent = await f.service.create({ data: { amount: 100 } });
  removals.push(() => purgeFixture(f.service.repository, intent.id));
  await withConsistencyTransaction(getDrizzle({}), () =>
    f.service.prepareCheckoutDispatch({
      id: intent.id,
      provider: "cloudpayments",
      currencyId: currency.id,
      metadata: { email: "customer@example.test" },
    }),
  );
  await f.service.claimCheckoutDispatch({
    id: intent.id,
    provider: "cloudpayments",
  });

  const expiresBefore = new Date(Date.now() + 1000);
  await f.service.failUninitializedPaymentIntent(intent.id, expiresBefore);
  await f.service.failUnpaidIntent(intent.id, intent.status);
  expect(await f.service.findById({ id: intent.id })).toMatchObject({
    status: "requires_payment_method",
    checkoutDispatchState: "dispatching",
  });

  const { invoice: invoices, paymentIntentsToInvoices: links } =
    f.service.module;
  const invoice = await invoices.create({
    data: { provider: "cloudpayments", amount: 100, status: "open" },
  });
  removals.push(() => removeInvoice(invoices, invoice.id));
  const link = await links.create({
    data: { paymentIntentId: intent.id, invoiceId: invoice.id },
  });
  removals.push(() => purgeFixture(links.repository, link.id));
  await f.service.module.paymentIntentsToCurrencies.create({
    data: { paymentIntentId: intent.id, currencyId: currency.id },
  });
  await f.service.expireInvoice({
    invoiceId: invoice.id,
    provider: "cloudpayments",
    expiresBefore,
  });
  expect(await invoices.findById({ id: invoice.id })).toMatchObject({
    status: "open",
  });

  const receipt = {
    invoiceId: invoice.id,
    provider: "cloudpayments",
    amount: 100,
    confirmation: { paymentId: randomUUID(), currency: "USD" },
  };
  await Promise.all([
    f.service.settlePayment(receipt),
    f.service.settlePayment(receipt),
  ]);
  expect(await f.service.findById({ id: intent.id })).toMatchObject({
    status: "succeeded",
  });
  expect(
    await f.service.module.invoicesToTransactions.find({
      params: {
        filters: {
          and: [{ column: "invoiceId", method: "eq", value: invoice.id }],
        },
      },
    }),
  ).toHaveLength(1);
});

it("keeps one provider payment across redelivery, adds late IDs and rejects conflicting evidence", async () => {
  const f = await fixture("stripe");
  const second = await fixture("stripe");
  const other = createService(createAppAssembly());
  const paymentId = "pi_" + randomUUID();
  const input = {
    invoiceId: f.invoice.id,
    provider: "stripe",
    amount: 100,
    confirmation: { paymentId, currency: "USD" },
  };
  await Promise.all([
    f.service.settlePayment(input),
    other.settlePayment(input),
  ]);
  const confirmation = {
    ...input.confirmation,
    chargeId: "ch_" + randomUUID(),
    balanceTransactionId: "txn_" + randomUUID(),
  };
  await f.service.settlePayment({ ...input, confirmation });
  const db = getDrizzle({});
  const links = await db
    .select()
    .from(InvoiceTransactions)
    .where(eq(InvoiceTransactions.invoiceId, f.invoice.id));
  expect(links).toHaveLength(1);
  expect(
    await f.service.module.transaction.findByIdReceipt({
      id: links[0].transactionId,
    }),
  ).toMatchObject({
    kind: "payment",
    state: "posted",
    provider: "stripe",
    providerConfirmation: paymentId,
    providerChargeId: confirmation.chargeId,
    providerBalanceTransactionId: confirmation.balanceTransactionId,
    currencyId: f.currencyId,
    walletPosting: null,
  });
  await expect(
    other.settlePayment({
      ...input,
      confirmation: { ...confirmation, chargeId: "different" },
    }),
  ).rejects.toThrow("identity changed");
  await expect(
    other.settlePayment({
      ...input,
      confirmation: { ...confirmation, currency: "RUB" },
    }),
  ).rejects.toThrow("currency");
  await expect(
    other.settlePayment({ ...input, invoiceId: second.invoice.id }),
  ).rejects.toThrow("another invoice");
  expect((await f.invoices.findById({ id: second.invoice.id }))?.status).toBe(
    "open",
  );
});

it("accepts a provider payment for only one of two invoices racing for the same provider ID", async () => {
  const fixtures = await Promise.all([fixture("stripe"), fixture("stripe")]);
  const confirmation = { paymentId: "pi_" + randomUUID(), currency: "USD" };
  const submit = (f: (typeof fixtures)[number]) =>
    f.service.settlePayment({
      invoiceId: f.invoice.id,
      provider: "stripe",
      amount: 100,
      confirmation,
    });
  const result = await Promise.allSettled(fixtures.map(submit));
  expect(result.filter((row) => row.status === "fulfilled")).toHaveLength(1);
  const statuses = await Promise.all(
    fixtures.map((f) => f.invoices.findById({ id: f.invoice.id })),
  );
  expect(statuses.map((row) => row?.status).sort()).toEqual(["open", "paid"]);
  const db = getDrizzle({});
  expect(
    await db
      .select()
      .from(InvoiceTransactions)
      .where(
        inArray(
          InvoiceTransactions.invoiceId,
          fixtures.map((f) => f.invoice.id),
        ),
      ),
  ).toHaveLength(1);
});

it("credits a confirmed invoice once and rolls back a competing credit with a different key", async () => {
  const f = await fixture("dummy");
  const billing = createServices(createAppAssembly());
  const db = getDrizzle({});
  const wallets = await db.insert(Wallet).values([{}, {}]).returning();
  const walletIds = wallets.map((wallet) => wallet.id);
  try {
    for (const id of walletIds) {
      await billing.wallet.updateCurrencyPolicy(id, "single", [f.currencyId]);
    }
    const jobs = walletIds.map((walletId) => ({
      walletId,
      currencyId: f.currencyId,
      operationKey: randomUUID(),
      purpose: "test-deposit",
      amount: "100",
    }));
    const submit = (job: (typeof jobs)[number]) =>
      billing.transaction.creditExternal(job, { invoiceId: f.invoice.id });
    await expect(submit(jobs[0])).rejects.toThrow("confirmed invoice");
    await f.service.settlePayment({
      invoiceId: f.invoice.id,
      provider: "dummy",
      amount: 100,
    });
    const results = await Promise.allSettled(jobs.map(submit));
    const winner = results.findIndex((row) => row.status === "fulfilled");
    expect(results.filter((row) => row.status === "fulfilled")).toHaveLength(1);
    const replay = await submit(jobs[winner]);
    expect(replay.walletPosting?.amount).toBe("100");
    expect(
      await billing.walletsToCurrencies.total(walletIds[winner], f.currencyId),
    ).toBe("100");
    expect(
      await billing.walletsToCurrencies.total(
        walletIds[1 - winner],
        f.currencyId,
      ),
    ).toBe("0");
    const links = await db
      .select()
      .from(InvoiceTransactions)
      .where(eq(InvoiceTransactions.invoiceId, f.invoice.id));
    expect(links.map((link) => link.variant).sort()).toEqual([
      "payment",
      "wallet-deposit",
    ]);
  } finally {
    const credits = db
      .select({ id: InvoiceTransactions.transactionId })
      .from(InvoiceTransactions)
      .where(
        and(
          eq(InvoiceTransactions.invoiceId, f.invoice.id),
          eq(InvoiceTransactions.variant, "wallet-deposit"),
        ),
      );
    await db.delete(Transaction).where(inArray(Transaction.id, credits));
    await db.delete(Balance).where(inArray(Balance.walletId, walletIds));
    await db.delete(Wallet).where(inArray(Wallet.id, walletIds));
  }
});

it("records invoice allocations separately and enriches a payment shared by two invoices", async () => {
  const fixtures = await Promise.all([fixture("stripe"), fixture("stripe")]);
  const paymentId = "pi_" + randomUUID();
  const inputs = fixtures.map((f) => ({
    invoiceId: f.invoice.id,
    provider: "stripe",
    amount: 100,
    confirmedCurrency: "USD",
    providerPayments: [
      {
        invoicePaymentId: "inpay_" + randomUUID(),
        paymentId,
        amount: "70",
        currency: "USD",
      },
    ],
  }));
  // The balance of each invoice is covered by customer credit.
  await Promise.all(fixtures.map((f, i) => f.service.settlePayment(inputs[i])));
  const charge = {
    provider: "stripe",
    currency: "USD",
    amount: "140",
    paymentId,
    chargeId: "ch_" + randomUUID(),
    balanceTransactionId: "txn_" + randomUUID(),
  };
  await expect(
    fixtures[0].service.module.transaction.enrichProviderPayment({
      ...charge,
      amount: "139.99",
    }),
  ).rejects.toThrow("Captured amount differs");
  await fixtures[0].service.module.transaction.enrichProviderPayment(charge);
  const db = getDrizzle({});
  for (const [i, f] of fixtures.entries()) {
    const rows = await db
      .select({
        variant: InvoiceTransactions.variant,
        transaction: Transaction,
      })
      .from(InvoiceTransactions)
      .innerJoin(
        Transaction,
        eq(Transaction.id, InvoiceTransactions.transactionId),
      )
      .where(eq(InvoiceTransactions.invoiceId, f.invoice.id));
    expect(rows).toHaveLength(2);
    expect(
      rows.find((r) => r.variant === "payment")?.transaction,
    ).toMatchObject({
      kind: "payment",
      amount: "100.000000000000000000",
      providerConfirmation: null,
    });
    expect(
      rows.find((r) => r.variant === "provider-payment")?.transaction,
    ).toMatchObject({
      kind: "payment-application",
      amount: "70.000000000000000000",
      providerInvoicePaymentId: inputs[i].providerPayments[0].invoicePaymentId,
      providerConfirmation: paymentId,
      providerChargeId: charge.chargeId,
      providerBalanceTransactionId: charge.balanceTransactionId,
    });
    await f.service.settlePayment(inputs[i]);
  }
  const third = await fixture("stripe");
  await expect(
    third.service.settlePayment({ ...inputs[0], invoiceId: third.invoice.id }),
  ).rejects.toThrow("application belongs to another invoice");
  await expect(
    third.service.settlePayment({
      ...inputs[0],
      invoiceId: third.invoice.id,
      confirmedCurrency: "RUB",
    }),
  ).rejects.toThrow("currency");
  await expect(
    third.service.settlePayment({
      ...inputs[0],
      invoiceId: third.invoice.id,
      providerPayments: [{ ...inputs[0].providerPayments[0], amount: "101" }],
    }),
  ).rejects.toThrow("differ from the invoice");
  expect(
    (await third.invoices.findById({ id: third.invoice.id }))?.status,
  ).toBe("open");
});

it("rolls back documents and the provider transaction when the invoice link fails", async () => {
  const f = await fixture("stripe");
  const input = {
    invoiceId: f.invoice.id,
    provider: "stripe",
    amount: 100,
    confirmation: { paymentId: "pi_" + randomUUID(), currency: "USD" },
  };
  const broken = jest
    .spyOn(f.service.module.invoicesToTransactions, "create")
    .mockRejectedValueOnce(new Error("fixture invoice link failure"));
  await expect(f.service.settlePayment(input)).rejects.toThrow(
    "fixture invoice link failure",
  );
  expect((await f.invoices.findById({ id: f.invoice.id }))?.status).toBe(
    "open",
  );
  expect((await f.service.findById({ id: f.intent.id }))?.status).toBe(
    "requires_payment_method",
  );
  const calls = () =>
    getDrizzle({})
      .select()
      .from(Transaction)
      .where(
        eq(Transaction.providerConfirmation, input.confirmation.paymentId),
      );
  expect(await calls()).toHaveLength(0);
  broken.mockRestore();
  await f.service.settlePayment(input);
  expect(await calls()).toHaveLength(1);
});
