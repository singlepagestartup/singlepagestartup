/**
 * BDD Suite: paid subscription periods.
 * Given an order and the invoices issued for it.
 * When a buyer pays, a confirmation arrives late or the provider retries.
 * Then the buyer receives the agreed interval once and keeps its original dates.
 */
import { Service as PaymentIntent } from "@sps/billing/models/payment-intent/backend/app/api/src/lib/service";
import { Service } from "./index";
import { intervalEnd } from "./utils";

const invoice = (id: string, createdAt: string, status = "paid") => ({
  id,
  createdAt: new Date(createdAt),
  status,
});

function fixture(
  overrides: Record<string, unknown> = {},
  invoices = [invoice("invoice-a", "2026-10-20T00:00:00Z")],
) {
  let order: any = {
    id: "order",
    status: "paid",
    type: "history",
    updatedAt: new Date("2026-10-21T00:00:00Z"),
    subscriptionPeriodStartsAt: null,
    subscriptionPeriodEndsAt: null,
    subscriptionPeriodInvoiceId: null,
    checkoutAttributesByCurrency: { type: "subscription", interval: "day" },
    ordersToBillingModulePaymentIntents: [
      {
        billingModulePaymentIntent: {
          status: "succeeded",
          paymentIntentsToInvoices: invoices.map((invoice) => ({ invoice })),
        },
      },
    ],
    ...overrides,
  };
  const service = new Service({
    paymentIntent: PaymentIntent.prototype,
    findByIdExtended: async () => order,
    findById: async ({ id }) => (id === "source" ? order.sourceOrder : order),
    writeSubscriptionPeriod: async ({
      before,
      startsAt,
      endsAt,
      invoiceId,
      status,
    }) => {
      if (
        before.subscriptionPeriodInvoiceId !== order.subscriptionPeriodInvoiceId
      )
        return undefined;
      order = {
        ...order,
        subscriptionPeriodStartsAt: startsAt,
        subscriptionPeriodEndsAt: endsAt,
        subscriptionPeriodInvoiceId: invoiceId,
        status,
      };
      return order;
    },
  });
  return { service, order: () => order };
}

describe("confirmed subscription period", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-10-23T10:00:00Z"));
  });
  afterEach(() => jest.useRealTimers());

  it("gives delayed first payment a complete interval from acceptance", async () => {
    const { service } = fixture();
    const result = await service.execute({
      id: "order",
      expectedInvoiceId: null,
    });
    expect(result.accepted).toBe(true);
    expect(result.order.subscriptionPeriodStartsAt).toEqual(
      new Date("2026-10-23T10:00:00Z"),
    );
    expect(result.order.subscriptionPeriodEndsAt).toEqual(
      new Date("2026-10-24T10:00:00Z"),
    );
    expect(result.order.status).toBe("delivering");
  });

  it("accepts one invoice once under simultaneous retries", async () => {
    const { service, order } = fixture();
    const acceptedPeriod = {
      subscriptionPeriodInvoiceId: "invoice-a",
      subscriptionPeriodStartsAt: new Date("2026-10-23T10:00:00Z"),
      subscriptionPeriodEndsAt: new Date("2026-10-24T10:00:00Z"),
      status: "delivering",
    };
    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        service.execute({ id: "order", expectedInvoiceId: null }),
      ),
    );
    expect(results.filter((item) => item.accepted)).toHaveLength(1);
    for (const result of results) {
      expect(result.order).toMatchObject(acceptedPeriod);
    }
    expect(order()).toMatchObject(acceptedPeriod);

    jest.setSystemTime(new Date("2026-10-23T12:00:00Z"));
    const replay = await service.execute({
      id: "order",
      expectedInvoiceId: "invoice-a",
    });
    expect(replay.accepted).toBe(false);
    expect(replay.order).toMatchObject(acceptedPeriod);
    expect(order()).toMatchObject(acceptedPeriod);
  });

  it.each(["2026-10-25T10:00:00Z", "2026-10-22T10:00:00Z"])(
    "keeps an accepted period immutable when a second invoice appears %s",
    async (endsAt) => {
      const { service } = fixture(
        {
          status: "delivering",
          subscriptionPeriodInvoiceId: "invoice-a",
          subscriptionPeriodStartsAt: new Date("2026-10-20T10:00:00Z"),
          subscriptionPeriodEndsAt: new Date(endsAt),
        },
        [
          invoice("invoice-b", "2026-10-22T00:00:00Z"),
          invoice("invoice-a", "2026-10-20T00:00:00Z"),
        ],
      );
      const result = await service.execute({
        id: "order",
        expectedInvoiceId: "invoice-a",
      });
      expect(result.accepted).toBe(false);
      expect(result.order.subscriptionPeriodInvoiceId).toBe("invoice-a");
      expect(result.order.subscriptionPeriodEndsAt).toEqual(new Date(endsAt));
      expect(result.order.subscriptionPeriodStartsAt).toEqual(
        new Date("2026-10-20T10:00:00Z"),
      );
    },
  );

  it.each([
    ["2026-10-24T10:00:00Z", "2026-10-24T10:00:00Z", "2026-10-25T10:00:00Z"],
    ["2026-10-22T10:00:00Z", "2026-10-23T10:00:00Z", "2026-10-24T10:00:00Z"],
  ])(
    "gives the new order its own early or late paid interval after %s",
    async (sourceEnd, expectedStart, expectedEnd) => {
      const { service } = fixture({
        subscriptionSourceOrderId: "source",
        subscriptionSourceInvoiceId: "previous",
        sourceOrder: {
          subscriptionPeriodInvoiceId: "previous",
          subscriptionPeriodEndsAt: new Date(sourceEnd),
        },
      });
      const result = await service.execute({
        id: "order",
        expectedInvoiceId: null,
      });
      expect(result.accepted).toBe(true);
      expect(result.order.subscriptionPeriodStartsAt).toEqual(
        new Date(expectedStart),
      );
      expect(result.order.subscriptionPeriodEndsAt).toEqual(
        new Date(expectedEnd),
      );
    },
  );

  it("preserves the trusted provider period when delivery confirmation arrives late", async () => {
    const { service } = fixture({
      subscriptionScheduledStartsAt: new Date("2026-10-20T10:00:00Z"),
      subscriptionScheduledEndsAt: new Date("2026-10-24T10:00:00Z"),
    });
    const result = await service.execute({
      id: "order",
      expectedInvoiceId: null,
    });
    expect(result.order.subscriptionPeriodStartsAt).toEqual(
      new Date("2026-10-20T10:00:00Z"),
    );
    expect(result.order.subscriptionPeriodEndsAt).toEqual(
      new Date("2026-10-24T10:00:00Z"),
    );
  });

  it("ignores an OPEN renewal and an older paid invoice", async () => {
    const paidPeriod = {
      status: "delivering",
      subscriptionPeriodInvoiceId: "invoice-b",
      subscriptionPeriodStartsAt: new Date("2026-10-22T00:00:00Z"),
      subscriptionPeriodEndsAt: new Date("2026-10-23T00:00:00Z"),
    };
    const { service, order } = fixture(structuredClone(paidPeriod), [
      invoice("invoice-a", "2026-10-20T00:00:00Z"),
      invoice("invoice-b", "2026-10-21T00:00:00Z"),
      invoice("invoice-c", "2026-10-22T00:00:00Z", "open"),
    ]);
    const result = await service.execute({
      id: "order",
      expectedInvoiceId: "invoice-b",
    });
    expect(result.accepted).toBe(false);
    expect(result.order).toMatchObject(paidPeriod);
    expect(order()).toMatchObject(paidPeriod);
  });

  it("orders equal creation dates by stable invoice id", async () => {
    const { service } = fixture({}, [
      invoice("invoice-b", "2026-10-20T00:00:00Z"),
      invoice("invoice-a", "2026-10-20T00:00:00Z"),
    ]);
    expect(
      (await service.execute({ id: "order", expectedInvoiceId: null })).order
        .subscriptionPeriodInvoiceId,
    ).toBe("invoice-b");
  });

  it("refuses an unowned/unpaid invoice and a legacy row without freeze", async () => {
    await expect(
      fixture({}, [
        invoice("open", "2026-10-20T00:00:00Z", "open"),
      ]).service.execute({ id: "order", expectedInvoiceId: null }),
    ).rejects.toThrow("confirmed paid invoice");
    await expect(
      fixture({ status: "delivering" }).service.execute({
        id: "order",
        expectedInvoiceId: null,
      }),
    ).rejects.toThrow("frozen");
  });

  it("freezes the legacy delivery clock without prolonging it and is replay safe", async () => {
    const { service, order } = fixture({ status: "delivering" });
    const input = { id: "order", expectedUpdatedAt: "2026-10-21T00:00:00Z" };
    const frozen = {
      status: "delivering",
      subscriptionPeriodInvoiceId: "invoice-a",
      subscriptionPeriodStartsAt: new Date(input.expectedUpdatedAt),
      subscriptionPeriodEndsAt: new Date("2026-10-22T00:00:00Z"),
    };
    expect(await service.freeze(input)).toMatchObject({
      accepted: true,
      order: frozen,
    });
    jest.setSystemTime(new Date("2026-11-02T10:00:00Z"));
    expect(await service.freeze(input)).toMatchObject({
      accepted: false,
      order: frozen,
    });
    expect(order()).toMatchObject(frozen);
  });

  it("refuses a concurrent legacy update and incomplete period", async () => {
    await expect(
      fixture({ status: "delivering" }).service.freeze({
        id: "order",
        expectedUpdatedAt: "2026-10-19T00:00:00Z",
      }),
    ).rejects.toThrow("changed");
    await expect(
      fixture({
        status: "delivering",
        subscriptionPeriodEndsAt: new Date(),
      }).service.freeze({
        id: "order",
        expectedUpdatedAt: "2026-10-21T00:00:00Z",
      }),
    ).rejects.toThrow("Incomplete");
  });

  it.each([
    ["minute", "2026-12-31T23:59:00", "2027-01-01T00:00:00"],
    ["hour", "2026-12-31T23:30:00", "2027-01-01T00:30:00"],
    ["day", "2026-12-31T10:00:00", "2027-01-01T10:00:00"],
    ["week", "2026-12-28T10:00:00", "2027-01-04T10:00:00"],
    ["four_weeks", "2026-12-20T10:00:00", "2027-01-17T10:00:00"],
    ["month", "2026-12-31T10:00:00", "2027-01-31T10:00:00"],
    ["month", "2024-02-01T10:00:00", "2024-03-01T10:00:00"],
    ["year", "2023-12-31T10:00:00", "2024-12-31T10:00:00"],
    ["year", "2024-02-28T10:00:00", "2025-02-28T10:00:00"],
  ])(
    "ends a %s subscription starting at %s on %s",
    (interval, startsAt, expectedEnd) => {
      expect(intervalEnd(new Date(startsAt), interval)).toEqual(
        new Date(expectedEnd),
      );
    },
  );
});
