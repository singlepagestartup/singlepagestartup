/**
 * Given customers with pending orders and active or expiring subscriptions
 * When a payment is confirmed or a delivery period ends
 * Then each customer keeps exactly the access their purchases provide.
 */

const mockSubjectsToRolesCreate = jest.fn();
const mockSubjectsToRolesDelete = jest.fn();
const mockEcommerceOrderUpdate = jest.fn();
const mockEcommerceOrderCheck = jest.fn();
const mockSubjectProductCheckout = jest.fn();
const mockSubjectNotify = jest.fn();
const mockLoggerError = jest.fn();

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_SECRET_KEY: "test-rbac-secret",
}));

jest.mock("@sps/backend-utils", () => ({
  logger: {
    error: (...args: unknown[]) => mockLoggerError(...args),
  },
}));

jest.mock("@sps/rbac/relations/subjects-to-roles/sdk/server", () => ({
  api: {
    create: (...args: unknown[]) => mockSubjectsToRolesCreate(...args),
    delete: (...args: unknown[]) => mockSubjectsToRolesDelete(...args),
  },
}));

jest.mock("@sps/ecommerce/models/order/sdk/server", () => ({
  api: {
    update: (...args: unknown[]) => mockEcommerceOrderUpdate(...args),
    check: (...args: unknown[]) => mockEcommerceOrderCheck(...args),
  },
}));

jest.mock("@sps/rbac/models/subject/sdk/server", () => ({
  api: {
    ecommerceModuleProductCheckout: () => {
      throw new Error("Unexpected Subject loopback HTTP");
    },
  },
}));

import { Service as PaymentIntent } from "@sps/billing/models/payment-intent/backend/app/api/src/lib/service";
import { ECOMMERCE_ORDER_PROCEED_BATCH_LIMIT, Service } from "./index";
import { Service as OrderWork } from "@sps/ecommerce/models/order/backend/app/api/src/lib/service/singlepage/work";
import { Service as PeriodService } from "@sps/ecommerce/models/order/backend/app/api/src/lib/service/singlepage/subscription-period";
import { WalletSettlement } from "@sps/ecommerce/models/order/backend/app/api/src/lib/service/singlepage/wallet-settlement";
import { Service as SubjectsToRolesService } from "@sps/rbac/relations/subjects-to-roles/backend/app/api/src/lib/service/singlepage";
import { Service as RoleRevocation } from "../role-revocation";

describe("durable subscription grant revocation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-10-23T10:00:00Z"));
  });
  afterEach(() => {
    jest.useRealTimers();
    mockSubjectsToRolesCreate.mockReset();
    mockSubjectsToRolesDelete.mockReset();
    mockEcommerceOrderUpdate.mockReset();
  });

  it("skips a paid order with a paid invoice but an unconfirmed payment intent", async () => {
    const { service, order, grants } = lifecycle("paid", false, false);
    order().ordersToBillingModulePaymentIntents[0].billingModulePaymentIntent.status =
      "processing";
    await service.execute({});
    expect(grants()).toEqual([]);
    await service.execute({});
    expect(grants()).toEqual([]);
    expect(order()).toMatchObject({
      status: "paid",
      subscriptionPeriodStartsAt: null,
      subscriptionPeriodEndsAt: null,
      subscriptionPeriodInvoiceId: null,
    });
    expect(mockLoggerError).toHaveBeenCalledTimes(1);
    expect(mockLoggerError).toHaveBeenCalledWith(
      "RBAC ecommerce order proceed skipped an order without a confirmed payment",
      {
        orderId: "subscription",
        orderStatus: "paid",
        subjectId: "subject",
      },
    );
  });

  it.each([
    { receiptId: "receipt", owner: "subject", granted: true },
    { receiptId: null, owner: "subject", granted: false },
    { receiptId: "receipt", owner: "other-subject", granted: false },
  ])(
    "grants a one-off product without a provider invoice only for the buyer's posted wallet purchase ($receiptId, $owner)",
    async ({ receiptId, owner, granted }) => {
      const { service, order, grants } = lifecycle("paid", false, false);
      order().checkoutAttributesByCurrency = { type: "one_off", amount: 100 };
      order().ordersToBillingModulePaymentIntents = [];
      Object.assign(service.modules.ecommerce.order, {
        walletSettlement: new WalletSettlement({
          ordersToBillingModulePaymentIntents: {
            walletCheckouts: async ({ orderIds }: { orderIds: string[] }) =>
              orderIds.includes("subscription")
                ? [{ receiptId, terms: { payerWalletId: "payer-wallet" } }]
                : [],
          },
        } as any),
      });
      Object.assign(service.module, {
        subjectsToBillingModuleTransactions: {
          initiators: async (ids: string[]) =>
            new Map(ids.map((id) => [id, owner])),
        },
      });
      await service.execute({ subjectId: "subject" });
      expect(grants()).toEqual(
        granted
          ? [
              {
                id: "grant-subscriber",
                subjectId: "subject",
                roleId: "subscriber",
              },
            ]
          : [],
      );
    },
  );

  function lifecycle(
    status: string,
    granted: boolean,
    activated = true,
    renewalStatus = "paid",
  ) {
    let grants: any[] = granted
      ? [{ id: "grant", roleId: "subscriber", subjectId: "subject" }]
      : [];
    let order: any = {
      id: "subscription",
      type: "history",
      status,
      updatedAt: new Date("2026-10-22T10:00:00Z"),
      subscriptionPeriodStartsAt: activated
        ? new Date("2026-10-22T10:00:00Z")
        : null,
      subscriptionPeriodEndsAt: activated
        ? new Date("2026-10-23T10:00:00Z")
        : null,
      subscriptionPeriodInvoiceId: activated ? "invoice-a" : null,
      checkoutAttributesByCurrency: {
        amount: 0,
        type: "subscription",
        interval: "day",
      },
      ordersToFileStorageModuleFiles: [],
      ordersToProducts: [
        {
          productId: "product",
          product: { id: "product", productsToAttributes: [] },
        },
      ],
      ordersToBillingModulePaymentIntents: [
        {
          billingModulePaymentIntent: {
            status: "succeeded",
            id: "payment",
            type: "one_off",
            paymentIntentsToCurrencies: [{ currency: { id: "currency" } }],
            paymentIntentsToInvoices: [
              {
                invoice: {
                  id: "invoice-a",
                  status: "paid",
                  provider: "dummy",
                  amount: 0,
                  createdAt: new Date("2026-10-21T00:00:00Z"),
                },
              },
              {
                invoice: {
                  id: "invoice-b",
                  status: renewalStatus,
                  provider: "dummy",
                  amount: 0,
                  createdAt: new Date("2026-10-23T00:00:00Z"),
                },
              },
            ],
          },
        },
      ],
    };
    const { service } = createService();
    service.module.subjectsToEcommerceModuleOrders.find = jest
      .fn()
      .mockResolvedValue([
        { subjectId: "subject", ecommerceModuleOrderId: "subscription" },
      ]);
    service.module.subjectsToRoles.find = jest.fn(async () => grants);
    service.module.role.module.rolesToEcommerceModuleProducts.find = jest
      .fn()
      .mockResolvedValue([
        { roleId: "subscriber", ecommerceModuleProductId: "product" },
      ]);
    service.modules.ecommerce.order.find = jest.fn(async () => [order]);
    service.modules.ecommerce.order.findByIdExtended = jest.fn(
      async () => order,
    );
    const period = new PeriodService({
      paymentIntent: PaymentIntent.prototype,
      findByIdExtended: async () => order,
      findById: async () => order,
      writeSubscriptionPeriod: async ({
        before,
        startsAt,
        endsAt,
        invoiceId,
        status,
      }) => {
        if (
          before.subscriptionPeriodInvoiceId !==
          order.subscriptionPeriodInvoiceId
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
    const accept = jest.fn((props) => period.execute(props));
    service.modules.ecommerce.order.acceptSubscriptionPeriod = accept;
    service.modules.ecommerce.order.assertSubscriptionPayment = (props) =>
      period.assertPayment(props);
    mockSubjectsToRolesCreate.mockImplementation(async ({ data }) => {
      grants = [...grants, { id: `grant-${data.roleId}`, ...data }];
    });
    service.module.subjectsToRoles.update = jest.fn(async ({ id, data }) => {
      grants = grants.map((grant) =>
        grant.id === id ? { ...grant, ...data } : grant,
      );
      return grants.find((grant) => grant.id === id);
    });
    mockSubjectsToRolesDelete.mockImplementation(async ({ id }) => {
      grants = grants.filter((grant) => grant.id !== id);
    });
    mockEcommerceOrderUpdate.mockImplementation(async ({ data }) => {
      order = { ...order, ...data };
      return order;
    });
    jest.spyOn(service, "notifyAdmin").mockResolvedValue(undefined);
    jest.spyOn(service, "notifyOrderOwner").mockResolvedValue(undefined);
    return { service, accept, order: () => order, grants: () => grants };
  }

  it.each([false, true])(
    "keeps an opted-in one-off digital Role after delivery (existing grant %s)",
    async (existing) => {
      const f = lifecycle("paid", existing, false);
      f.order().checkoutAttributesByCurrency.type = "one_off";
      Object.assign(f.order().ordersToProducts[0].product, {
        type: "one_off",
        kind: "digital",
      });
      f.service.module.role.module.rolesToEcommerceModuleProducts.find = jest
        .fn()
        .mockResolvedValue([
          {
            ecommerceModuleProductId: "product",
            roleId: "subscriber",
            variant: "permanent",
          },
          {
            ecommerceModuleProductId: "product",
            roleId: "temporary",
            variant: "default",
          },
        ]);
      await f.service.execute({ subjectId: "subject" });
      expect(f.order().status).toBe("approving");
      expect(f.grants()).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            roleId: "subscriber",
            variant: "permanent",
          }),
          expect.objectContaining({ roleId: "temporary" }),
        ]),
      );
      expect(
        f.grants().filter(({ roleId }) => roleId === "subscriber"),
      ).toHaveLength(1);
      expect(
        f.grants().find(({ roleId }) => roleId === "temporary")?.variant,
      ).toBeUndefined();
      f.order().status = "delivered";
      await f.service.execute({ subjectId: "subject" });
      expect(f.order().status).toBe("completed");
      expect(f.grants()).toEqual([
        expect.objectContaining({ roleId: "subscriber", variant: "permanent" }),
      ]);
      f.order().status = "delivered";
      f.order().checkoutAttributesByCurrency.type = "subscription";
      await f.service.execute({ subjectId: "subject" });
      expect(f.order().status).toBe("expired");
      expect(f.grants()).toEqual([
        expect.objectContaining({ roleId: "subscriber", variant: "permanent" }),
      ]);
    },
  );

  it.each([
    { type: "one_off", kind: "digital", status: "processing", grants: 0 },
    { type: "one_off", kind: "physical", status: "succeeded", grants: 1 },
    { type: "subscription", kind: "digital", status: "succeeded", grants: 1 },
  ])(
    "does not persist access for $type $kind with payment $status",
    async ({ type, kind, status, grants }) => {
      const f = lifecycle("paid", false, false);
      f.order().checkoutAttributesByCurrency.type = type;
      Object.assign(f.order().ordersToProducts[0].product, { type, kind });
      f.order().ordersToBillingModulePaymentIntents[0].billingModulePaymentIntent.status =
        status;
      f.service.module.role.module.rolesToEcommerceModuleProducts.find = jest
        .fn()
        .mockResolvedValue([
          {
            ecommerceModuleProductId: "product",
            roleId: "subscriber",
            variant: "permanent",
          },
        ]);
      await f.service.execute({ subjectId: "subject" });
      expect(f.grants()).toEqual(
        grants
          ? [
              {
                id: "grant-subscriber",
                subjectId: "subject",
                roleId: "subscriber",
              },
            ]
          : [],
      );
      if (!grants) {
        expect(f.order().status).toBe("paid");
        return;
      }

      jest.setSystemTime(new Date("2026-10-25T10:00:00Z"));
      f.order().status = "delivered";
      await f.service.execute({ subjectId: "subject" });
      expect(f.grants()).toEqual([]);
      expect(f.order().status).toBe(
        type === "subscription" ? "expired" : "completed",
      );
    },
  );

  it.each([
    ["delivering", "delivering"],
    ["requested_cancelation", "requested_cancelation"],
    ["paid", "paid"],
    ["delivered", "expired"],
  ])(
    "does not regrant or reactivate revoked %s orders even with a new paid invoice",
    async (status, expectedStatus) => {
      const { service, order, grants } = lifecycle(status, false);
      await service.execute({ subjectId: "subject" });
      expect(mockSubjectProductCheckout).not.toHaveBeenCalled();
      expect(grants()).toEqual([]);
      expect(order()).toMatchObject({
        status: expectedStatus,
        subscriptionPeriodInvoiceId: "invoice-a",
        subscriptionPeriodStartsAt: new Date("2026-10-22T10:00:00Z"),
        subscriptionPeriodEndsAt: new Date("2026-10-23T10:00:00Z"),
      });
    },
  );

  it("does not repair legacy delivering rows without a role or accepted period", async () => {
    const { service, order, grants } = lifecycle("delivering", false, false);
    await service.execute({ subjectId: "subject" });
    expect(grants()).toEqual([]);
    expect(order()).toMatchObject({
      status: "delivering",
      subscriptionPeriodInvoiceId: null,
      subscriptionPeriodStartsAt: null,
      subscriptionPeriodEndsAt: null,
    });
  });

  it("keeps the accepted period unchanged when another open or confirmed invoice is attached", async () => {
    for (const renewalStatus of ["open", "paid"]) {
      const { service, order, grants } = lifecycle(
        "delivering",
        true,
        true,
        renewalStatus,
      );
      await service.execute({ subjectId: "subject" });
      expect(order()).toMatchObject({
        status: "delivering",
        subscriptionPeriodInvoiceId: "invoice-a",
        subscriptionPeriodStartsAt: new Date("2026-10-22T10:00:00Z"),
        subscriptionPeriodEndsAt: new Date("2026-10-23T10:00:00Z"),
      });
      expect(grants()).toEqual([
        { id: "grant", roleId: "subscriber", subjectId: "subject" },
      ]);
    }
  });

  it("does not reuse an accepted Order even after a second payment intent succeeds", async () => {
    const { service, order, grants } = lifecycle("delivering", true);
    const links = order().ordersToBillingModulePaymentIntents;
    const first = links[0].billingModulePaymentIntent;
    const renewal = {
      ...first,
      id: "renewal",
      status: "processing",
      paymentIntentsToInvoices: first.paymentIntentsToInvoices.splice(1),
    };
    links.push({ billingModulePaymentIntent: renewal });
    for (const status of ["processing", "succeeded", "succeeded"]) {
      renewal.status = status;
      await service.execute({ subjectId: "subject" });
      expect(order()).toMatchObject({
        status: "delivering",
        subscriptionPeriodInvoiceId: "invoice-a",
        subscriptionPeriodStartsAt: new Date("2026-10-22T10:00:00Z"),
        subscriptionPeriodEndsAt: new Date("2026-10-23T10:00:00Z"),
      });
      expect(grants()).toEqual([
        { id: "grant", roleId: "subscriber", subjectId: "subject" },
      ]);
    }
  });

  it("allows a new explicit purchase to issue its first role and activate its first period", async () => {
    const { service, order, grants } = lifecycle("paid", false, false);
    await service.execute({ subjectId: "subject" });
    expect(grants()).toEqual([
      { id: "grant-subscriber", roleId: "subscriber", subjectId: "subject" },
    ]);
    expect(order()).toMatchObject({
      status: "delivering",
      subscriptionPeriodInvoiceId: "invoice-b",
      subscriptionPeriodStartsAt: new Date("2026-10-23T10:00:00Z"),
      subscriptionPeriodEndsAt: new Date("2026-10-24T10:00:00Z"),
    });
  });

  it("does not issue the initial Role before a paid invoice has been verified", async () => {
    const { service, order, grants } = lifecycle("paid", false, false);
    for (const link of order().ordersToBillingModulePaymentIntents)
      for (const relation of link.billingModulePaymentIntent
        .paymentIntentsToInvoices)
        relation.invoice.status = "open";
    await service.execute({ subjectId: "subject" });
    expect(mockSubjectsToRolesCreate).not.toHaveBeenCalled();
    expect(grants()).toEqual([]);
    expect(order()).toMatchObject({
      status: "paid",
      subscriptionPeriodInvoiceId: null,
      subscriptionPeriodStartsAt: null,
      subscriptionPeriodEndsAt: null,
    });
  });

  it("uses the fresh Order instead of stale paid candidate data when a grant has been revoked", async () => {
    const { service, order, grants } = lifecycle("delivering", false);
    (service.modules.ecommerce.order.find as jest.Mock).mockResolvedValue([
      { ...order(), status: "paid", subscriptionPeriodInvoiceId: null },
    ]);
    await service.execute({ subjectId: "subject" });
    expect(grants()).toEqual([]);
    expect(order().subscriptionPeriodInvoiceId).toBe("invoice-a");
  });

  it("keeps a naturally expired recurring Order immutable after a late invoice on its original intent", async () => {
    const { service, order, grants } = lifecycle(
      "delivered",
      true,
      true,
      "open",
    );
    order().ordersToBillingModulePaymentIntents[0].billingModulePaymentIntent.type =
      "subscription";
    await service.execute({ subjectId: "subject" });
    expect(order().status).toBe("expired");
    expect(grants()).toHaveLength(0);
    expect(order().subscriptionRevokedAt).toBeUndefined();
    jest.setSystemTime(new Date("2026-10-23T13:00:00Z"));
    order().ordersToBillingModulePaymentIntents[0].billingModulePaymentIntent.paymentIntentsToInvoices[1].invoice.status =
      "paid";
    await service.execute({ subjectId: "subject" });
    expect(order().status).toBe("expired");
    expect(grants()).toHaveLength(0);
    expect(order().subscriptionPeriodStartsAt).toEqual(
      new Date("2026-10-22T10:00:00Z"),
    );
    expect(order().subscriptionPeriodEndsAt).toEqual(
      new Date("2026-10-23T10:00:00Z"),
    );
  });

  it("completes a non-subscription delivery through the trusted fulfillment grant removal", async () => {
    const { service, order, grants } = lifecycle(
      "delivered",
      true,
      true,
      "open",
    );
    const unrelatedGrant = {
      id: "other-grant",
      roleId: "other-role",
      subjectId: "subject",
    };
    grants().push(unrelatedGrant);
    order().checkoutAttributesByCurrency.type = "one_off";
    order().subscriptionPeriodInvoiceId = null;
    order().subscriptionPeriodStartsAt = null;
    order().subscriptionPeriodEndsAt = null;
    await service.execute({ subjectId: "subject" });
    expect(mockSubjectsToRolesDelete).toHaveBeenCalledWith({
      id: "grant",
      subjectId: "subject",
      orderId: "subscription",
    });
    expect(order().status).toBe("completed");
    expect(grants()).toEqual([unrelatedGrant]);
    expect(mockSubjectProductCheckout).not.toHaveBeenCalled();
  });

  it.each(["expired", "paid", "delivering"])(
    "never revives explicitly revoked %s Orders even after a Role is recreated",
    async (status) => {
      const { service, order, grants } = lifecycle(status, true);
      order().subscriptionRevokedAt = new Date("2026-10-23T09:00:00Z");
      await service.execute({ subjectId: "subject" });
      expect(order()).toMatchObject({
        status,
        subscriptionPeriodInvoiceId: "invoice-a",
        subscriptionPeriodStartsAt: new Date("2026-10-22T10:00:00Z"),
        subscriptionPeriodEndsAt: new Date("2026-10-23T10:00:00Z"),
        subscriptionRevokedAt: new Date("2026-10-23T09:00:00Z"),
      });
      expect(grants()).toEqual([
        { id: "grant", roleId: "subscriber", subjectId: "subject" },
      ]);
    },
  );

  it.each(["active", "expired", "unowned", "missing-role", "revoked"])(
    "preserves a shared grant only for another owned active valid subscription: %s",
    async (kind) => {
      const { service, order, grants } = lifecycle(
        "delivered",
        true,
        true,
        "open",
      );
      const sharedGrant = grants()[0];
      const unrelatedGrant = {
        id: "unrelated-grant",
        roleId: "unrelated",
        subjectId: "subject",
      };
      grants().push(unrelatedGrant);
      const currentLink = {
        subjectId: "subject",
        ecommerceModuleOrderId: "subscription",
      };
      service.module.subjectsToEcommerceModuleOrders.find = jest
        .fn()
        .mockResolvedValue([
          currentLink,
          {
            subjectId: kind === "unowned" ? "other" : "subject",
            ecommerceModuleOrderId: "other-order",
          },
        ] as any);
      const other = {
        ...order(),
        id: "other-order",
        status: "delivering",
        subscriptionPeriodStartsAt: new Date("2026-10-23T00:00:00Z"),
        subscriptionPeriodEndsAt: new Date(
          kind === "expired" ? "2026-10-23T01:00:00Z" : "2026-10-24T00:00:00Z",
        ),
        subscriptionRevokedAt:
          kind === "revoked" ? new Date("2026-10-23T09:00:00Z") : null,
      };
      service.modules.ecommerce.order.find = jest.fn(async (props: any) =>
        props.params.filters.and.some(
          (filter: any) =>
            filter.column === "status" && filter.value.length === 2,
        )
          ? [other]
          : [order()],
      );
      service.modules.ecommerce.ordersToProducts.findSelection = jest
        .fn()
        .mockResolvedValue([
          { orderId: "other-order", productId: "other-product" },
        ]);
      service.module.role.module.rolesToEcommerceModuleProducts.find = jest.fn(
        async (props: any) =>
          props.params.filters.and[0].value.includes("other-product")
            ? [
                {
                  roleId: "subscriber",
                  ecommerceModuleProductId: "other-product",
                },
                ...(kind === "missing-role"
                  ? [
                      {
                        roleId: "revoked",
                        ecommerceModuleProductId: "other-product",
                      },
                    ]
                  : []),
              ]
            : [{ roleId: "subscriber", ecommerceModuleProductId: "product" }],
      ) as any;
      await service.execute({ subjectId: "subject" });
      expect(grants()).toEqual(
        kind === "active" ? [sharedGrant, unrelatedGrant] : [unrelatedGrant],
      );
    },
  );

  it("cancels one exact Order without globally revoking an expired Order sharing its Role", async () => {
    const cancel = lifecycle("canceling", true);
    const previouslyExpired = {
      ...cancel.order(),
      id: "expired-subscription",
      status: "expired",
    };
    const unrelatedGrant = {
      id: "unrelated-grant",
      roleId: "unrelated",
      subjectId: "subject",
    };
    cancel.grants().push(unrelatedGrant);
    const orders = [cancel.order(), previouslyExpired];
    const findOrder = (id: string) => orders.find((order) => order.id === id);
    const orderService = cancel.service.modules.ecommerce.order;
    orderService.find = jest.fn().mockResolvedValue(orders);
    orderService.findByIdExtended = jest.fn(async ({ id }) => findOrder(id));
    orderService.findByIdCheckoutAttributes = jest.fn(
      async ({ id }) => findOrder(id)?.checkoutAttributesByCurrency,
    );
    orderService.revokeSubscription = jest.fn(async ({ id }) => {
      const order = findOrder(id);
      order.subscriptionRevokedAt = new Date();
      return order;
    });
    orderService.update = jest.fn(async ({ id, data }) =>
      Object.assign(findOrder(id), data),
    );
    cancel.service.module.subjectsToEcommerceModuleOrders.find = jest
      .fn()
      .mockResolvedValue(
        orders.map(({ id }) => ({
          subjectId: "subject",
          ecommerceModuleOrderId: id,
        })),
      );
    const findGrant = (id: string) =>
      cancel.grants().find((grant) => grant.id === id);
    const grantsService = new SubjectsToRolesService({
      findFirstByField: async (_field: string, id: string) => findGrant(id),
      delete: async ({ id }: { id: string }) => {
        const grant = findGrant(id);
        await mockSubjectsToRolesDelete({ id });
        return grant;
      },
      withSubjectGrantTransaction: async (
        _subjectId: string,
        operation: () => Promise<unknown>,
      ) => operation(),
    } as never);
    grantsService.configureRevocation(
      new RoleRevocation({
        subjectsToEcommerceModuleOrders:
          cancel.service.module.subjectsToEcommerceModuleOrders,
        rolesToEcommerceModuleProducts:
          cancel.service.module.role.module.rolesToEcommerceModuleProducts,
        order: orderService,
      }),
    );
    Object.assign(cancel.service.module.subjectsToRoles, {
      delete: grantsService.delete.bind(grantsService),
      deleteForOrderFulfillment:
        grantsService.deleteForOrderFulfillment.bind(grantsService),
    });
    await cancel.service.execute({ subjectId: "subject" });
    expect(cancel.order()).toMatchObject({
      status: "canceled",
      subscriptionRevokedAt: new Date(),
    });
    expect(cancel.grants()).toEqual([unrelatedGrant]);
    expect(previouslyExpired.subscriptionRevokedAt).toBeUndefined();
    expect(previouslyExpired).toMatchObject({
      status: "expired",
      subscriptionPeriodInvoiceId: "invoice-a",
    });
  });

  it.each(["one_off", "subscription"])(
    "preserves existing Roles when canceling an unfulfilled %s purchase",
    async (type) => {
      const { service, order, grants } = lifecycle("canceling", true, false);
      order().checkoutAttributesByCurrency.type = type;
      service.modules.ecommerce.order.revokeSubscription = jest.fn(async () =>
        Object.assign(order(), { subscriptionRevokedAt: new Date() }),
      );
      await service.execute({ subjectId: "subject" });
      expect(order().status).toBe("canceled");
      expect(order().subscriptionRevokedAt).toBeUndefined();
      expect(grants()).toEqual([
        { id: "grant", roleId: "subscriber", subjectId: "subject" },
      ]);
    },
  );
});

function createService(props?: {
  candidateOrders?: any[];
  relationFindResults?: any[][];
  socialModuleChats?: any[];
  socialModuleProfilesToChats?: any[];
}) {
  const ecommerceModuleOrderFind = jest
    .fn()
    .mockResolvedValue(props?.candidateOrders ?? []);
  const subjectsToEcommerceModuleOrdersFind = jest.fn();
  for (const result of props?.relationFindResults ?? [[]]) {
    subjectsToEcommerceModuleOrdersFind.mockResolvedValueOnce(result);
  }

  subjectsToEcommerceModuleOrdersFind.mockResolvedValue([]);

  const service = new Service({
    repository: {
      lockOrderDelivery: async () => undefined,
      withOrderDelivery: async (
        _scope: unknown,
        operation: () => Promise<unknown>,
      ) => operation(),
    } as any,
    module: {
      subjectsToBillingModuleTransactions: {
        initiators: async () => new Map(),
      } as any,
      subjectsToBillingModuleWallets: {
        forWallet: jest.fn().mockResolvedValue(undefined),
      } as any,
      identity: { find: jest.fn().mockResolvedValue([]) } as any,
      role: Object.create({ find: jest.fn().mockResolvedValue([]) } as any, {
        module: {
          value: {
            rolesToEcommerceModuleProducts: {
              find: jest.fn().mockResolvedValue([]),
            } as any,
          },
        },
      }),
      subjectsToEcommerceModuleOrders: {
        find: subjectsToEcommerceModuleOrdersFind,
      } as any,
      subjectsToRoles: {
        find: jest.fn().mockResolvedValue([]),
        create: (...args: unknown[]) => mockSubjectsToRolesCreate(...args),
        delete: (...args: unknown[]) => mockSubjectsToRolesDelete(...args),
        deleteForOrderFulfillment: (...args: unknown[]) =>
          mockSubjectsToRolesDelete(...args),
      } as any,
      subjectsToIdentities: { find: jest.fn().mockResolvedValue([]) } as any,
    },
    modules: {
      billing: {
        paymentIntentsToInvoices: { find: jest.fn().mockResolvedValue([]) },
      } as any,
      crm: { task: { get: jest.fn() } } as any,
      social: {
        attribute: { find: jest.fn().mockResolvedValue([]) },
        chat: {
          find: jest.fn().mockResolvedValue(props?.socialModuleChats ?? []),
        },
        profilesToChats: {
          find: jest
            .fn()
            .mockResolvedValue(props?.socialModuleProfilesToChats ?? []),
        },
      } as any,
      ecommerce: {
        storesToProducts: { find: jest.fn().mockResolvedValue([]) },
        ordersToProducts: { findSelection: jest.fn().mockResolvedValue([]) },
        order: {
          paymentIntent: PaymentIntent.prototype,
          paymentEffects: {
            drain: jest.fn().mockResolvedValue(undefined),
            enqueueNotification: jest.fn(),
          },
          find: ecommerceModuleOrderFind,
          walletSettlement: {
            hasPostedPurchase: jest.fn().mockResolvedValue(false),
          },
          findByIdExtended: jest.fn(),
          lockForLifecycle: async () => undefined,
          hasSharedSubscriptionRenewal: jest.fn().mockResolvedValue(false),
          stopSubscriptionRenewal: jest.fn().mockResolvedValue(undefined),
          update: (...args: unknown[]) => mockEcommerceOrderUpdate(...args),
        },
      } as any,
      notification: {
        template: { find: jest.fn().mockResolvedValue([]) },
      } as any,
    },
    notify: mockSubjectNotify,
    ecommerceProductCheckout: mockSubjectProductCheckout,
  });

  return {
    ecommerceModuleOrderFind,
    service,
    subjectsToEcommerceModuleOrdersFind,
  };
}

describe("settled subscription retry cycles", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-10-23T10:00:00Z"));
  });
  afterEach(() => jest.useRealTimers());

  function cycles(sharedOrderId?: string) {
    const { service } = createService();
    const orders = new Map<string, any>();
    for (const [id, createdAt] of [
      ["original", "2026-10-21T10:00:00Z"],
      ["retry", "2026-10-22T10:00:00Z"],
    ]) {
      orders.set(id, {
        id,
        createdAt: new Date(createdAt),
        updatedAt: new Date(createdAt),
        type: "history",
        status: "paid",
        subscriptionPeriodInvoiceId: null,
        subscriptionPeriodStartsAt: null,
        subscriptionPeriodEndsAt: null,
        checkoutAttributesByCurrency: {
          type: "subscription",
          interval: "day",
          amount: 100,
        },
        ordersToProducts: [
          {
            productId: "pro",
            quantity: 1,
            product: { id: "pro", productsToAttributes: [] },
          },
        ],
        ordersToFileStorageModuleFiles: [],
        ordersToBillingModulePaymentIntents: [
          {
            billingModulePaymentIntent: {
              id: `${id}-intent`,
              type: "one_off",
              amount: 100,
              status: "succeeded",
              paymentIntentsToCurrencies: [{ currency: { id: "money" } }],
              paymentIntentsToInvoices: [
                {
                  invoice: {
                    id: `${id}-invoice`,
                    status: "paid",
                    provider: "dummy",
                    amount: 100,
                    createdAt: new Date(createdAt),
                  },
                },
              ],
            },
          },
        ],
      });
    }
    const matches = (row: any, props: any) =>
      (props?.params?.filters?.and ?? []).every((filter: any) => {
        const value = row[filter.column];
        if (filter.method === "eq") {
          return value === filter.value;
        }
        if (filter.method === "inArray") {
          return filter.value.includes(value);
        }
        if (filter.method === "isNull") {
          return value == null;
        }
        if (filter.method === "isNotNull") {
          return value != null;
        }
        if (filter.method === "gt") {
          return value > filter.value;
        }
        return true;
      });
    const owners = Array.from(orders.keys()).map((id) => ({
      subjectId: "subject",
      ecommerceModuleOrderId: id,
    }));
    service.module.subjectsToEcommerceModuleOrders.find = jest.fn(
      async (props) => owners.filter((row) => matches(row, props)) as any,
    );
    service.modules.ecommerce.order.find = jest.fn(async (props) =>
      Array.from(orders.values()).filter((row) => matches(row, props)),
    );
    service.modules.ecommerce.order.findById = jest.fn(async ({ id }) =>
      orders.get(id),
    );
    service.modules.ecommerce.order.findByIdExtended = jest.fn(async ({ id }) =>
      orders.get(id),
    );
    service.modules.ecommerce.order.update = jest.fn(async ({ id, data }) => {
      const next = { ...orders.get(id), ...data };
      orders.set(id, next);
      return next;
    });
    service.modules.ecommerce.order.hasSharedSubscriptionRenewal = jest.fn(
      async ({ id }) => id === sharedOrderId,
    );
    const period = new PeriodService({
      paymentIntent: PaymentIntent.prototype,
      findByIdExtended: async ({ id }) => orders.get(id),
      findById: async ({ id }) => orders.get(id),
      writeSubscriptionPeriod: async ({
        id,
        before,
        startsAt,
        endsAt,
        invoiceId,
        status,
      }) => {
        if (
          before.subscriptionPeriodInvoiceId !==
          orders.get(id).subscriptionPeriodInvoiceId
        ) {
          return undefined;
        }
        const next = {
          ...orders.get(id),
          subscriptionPeriodStartsAt: startsAt,
          subscriptionPeriodEndsAt: endsAt,
          subscriptionPeriodInvoiceId: invoiceId,
          status,
        };
        orders.set(id, next);
        return next;
      },
    });
    service.modules.ecommerce.order.assertSubscriptionPayment = (props) =>
      period.assertPayment(props);
    service.modules.ecommerce.order.acceptSubscriptionPeriod = (props) =>
      period.execute(props);
    const grants: any[] = [];
    service.module.subjectsToRoles.find = jest.fn(async () => grants);
    service.module.subjectsToRoles.create = jest.fn(async ({ data }) => {
      const grant = { id: "grant", ...data };
      grants.push(grant);
      return grant as any;
    });
    service.module.role.module.rolesToEcommerceModuleProducts.find = jest
      .fn()
      .mockResolvedValue([
        { ecommerceModuleProductId: "pro", roleId: "subscriber" },
      ]);
    jest.spyOn(service, "notifyAdmin").mockResolvedValue(undefined);
    jest.spyOn(service, "notifyOrderOwner").mockResolvedValue(undefined);
    const fulfill = (id: string) =>
      service.fromPaidStatus({
        order: orders.get(id),
        extendedOrder: orders.get(id),
        subjectToEcommerceModuleOrder: {
          subjectId: "subject",
          ecommerceModuleOrderId: id,
        },
      });
    return {
      service,
      orders,
      owners,
      fulfill,
      grants: () => grants,
    };
  }

  it("keeps the same provider contract through three paid periods when the grandparent has expired", async () => {
    const f = cycles();
    await f.fulfill("original");
    const second = f.orders.get("retry");
    second.subscriptionSourceOrderId = "original";
    second.subscriptionSourceInvoiceId = "original-invoice";
    await f.fulfill("retry");
    f.orders.get("original").status = "expired";
    const third = structuredClone(second);
    third.id = "third";
    third.createdAt = new Date("2026-10-23T10:00:00Z");
    third.status = "paid";
    third.subscriptionSourceOrderId = "retry";
    third.subscriptionSourceInvoiceId = "retry-invoice";
    third.subscriptionPeriodInvoiceId = null;
    third.subscriptionPeriodStartsAt = null;
    third.subscriptionPeriodEndsAt = null;
    third.ordersToBillingModulePaymentIntents[0].billingModulePaymentIntent.id =
      "third-intent";
    third.ordersToBillingModulePaymentIntents[0].billingModulePaymentIntent.paymentIntentsToInvoices[0].invoice.id =
      "third-invoice";
    f.orders.set("third", third);
    f.owners.push({ subjectId: "subject", ecommerceModuleOrderId: "third" });
    await f.fulfill("third");
    expect(f.orders.get("original").status).toBe("expired");
    expect(f.orders.get("retry").status).toBe("delivering");
    expect(f.orders.get("third").status).toBe("delivering");
    expect(
      f.service.modules.ecommerce.order.stopSubscriptionRenewal,
    ).not.toHaveBeenCalled();
  });

  it.each([
    ["original", "retry"],
    ["retry", "original"],
  ])(
    "accounts for both paid invoices when %s settles before %s",
    async (first, second) => {
      const f = cycles();
      await f.fulfill(first);
      await f.fulfill(second);
      jest.setSystemTime(new Date("2026-10-23T11:00:00Z"));
      await f.service.execute({ subjectId: "subject" });
      await f.fulfill(first);
      await f.fulfill(second);
      expect(f.grants()).toEqual([
        { id: "grant", subjectId: "subject", roleId: "subscriber" },
      ]);
      expect(f.orders.get("original")).toMatchObject({
        status: "requested_cancelation",
        subscriptionPeriodInvoiceId: "original-invoice",
        subscriptionPeriodStartsAt: new Date("2026-10-23T10:00:00Z"),
        subscriptionPeriodEndsAt: new Date("2026-10-24T10:00:00Z"),
      });
      expect(f.orders.get("retry")).toMatchObject({
        status: "delivering",
        subscriptionPeriodInvoiceId: "retry-invoice",
        subscriptionPeriodStartsAt: new Date("2026-10-23T10:00:00Z"),
        subscriptionPeriodEndsAt: new Date("2026-10-24T10:00:00Z"),
      });
      expect(
        f.service.modules.ecommerce.order.stopSubscriptionRenewal,
      ).toHaveBeenCalledWith({ id: "original" });
      expect(
        f.service.modules.ecommerce.order.stopSubscriptionRenewal,
      ).not.toHaveBeenCalledWith({ id: "retry" });
      expect(mockSubjectProductCheckout).not.toHaveBeenCalled();
    },
  );

  it.each(["expired", "delivered"])(
    "stops the older contract even when local coverage has ended (%s)",
    async (status) => {
      const f = cycles();
      await f.fulfill("original");
      const original = f.orders.get("original");
      original.status = status;
      original.subscriptionPeriodEndsAt = new Date(Date.now() - 1000);
      original.ordersToBillingModulePaymentIntents[0].billingModulePaymentIntent.type =
        "subscription";
      original.ordersToBillingModulePaymentIntents[0].billingModulePaymentIntent.paymentIntentsToInvoices[0].invoice.provider =
        "stripe";
      await f.fulfill("retry");
      expect(f.orders.get("original").status).toBe("canceling");
      expect(f.orders.get("retry").status).toBe("delivering");
      expect(
        f.service.modules.ecommerce.order.stopSubscriptionRenewal,
      ).toHaveBeenCalledWith({ id: "original" });
      expect(f.grants()).toHaveLength(1);
    },
  );

  it("keeps a legacy shared recurring contract and stops the independent retry", async () => {
    const f = cycles("original");
    await f.fulfill("retry");
    await f.fulfill("original");
    expect(f.orders.get("original").status).toBe("delivering");
    expect(f.orders.get("retry").status).toBe("requested_cancelation");
    expect(
      f.service.modules.ecommerce.order.stopSubscriptionRenewal,
    ).toHaveBeenCalledWith({ id: "retry" });
    expect(
      f.service.modules.ecommerce.order.stopSubscriptionRenewal,
    ).not.toHaveBeenCalledWith({ id: "original" });
  });

  it("retries a failed provider cancellation without repeating paid value", async () => {
    const f = cycles();
    const stoppedOrderIds: string[] = [];
    await f.fulfill("original");
    (f.service.modules.ecommerce.order.stopSubscriptionRenewal as jest.Mock)
      .mockImplementation(async ({ id }) => {
        stoppedOrderIds.push(id);
      })
      .mockRejectedValueOnce(new Error("Provider unavailable"));
    await f.fulfill("retry");
    expect(f.orders.get("original").status).toBe("requested_cancelation");
    expect(stoppedOrderIds).toEqual([]);
    expect(f.grants()).toEqual([
      { id: "grant", subjectId: "subject", roleId: "subscriber" },
    ]);
    jest.setSystemTime(new Date("2026-10-23T11:00:00Z"));
    await f.service.execute({ subjectId: "subject" });
    expect(stoppedOrderIds).toEqual(["original"]);
    expect(f.orders.get("original")).toMatchObject({
      status: "requested_cancelation",
      subscriptionPeriodInvoiceId: "original-invoice",
      subscriptionPeriodStartsAt: new Date("2026-10-23T10:00:00Z"),
      subscriptionPeriodEndsAt: new Date("2026-10-24T10:00:00Z"),
    });
    expect(f.orders.get("retry")).toMatchObject({
      status: "delivering",
      subscriptionPeriodInvoiceId: "retry-invoice",
      subscriptionPeriodStartsAt: new Date("2026-10-23T10:00:00Z"),
      subscriptionPeriodEndsAt: new Date("2026-10-24T10:00:00Z"),
    });
    expect(f.grants()).toEqual([
      { id: "grant", subjectId: "subject", roleId: "subscriber" },
    ]);
  });
});

describe("Given: unscoped RBAC ecommerce order proceed execution", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  /**
   * BDD Scenario: duplicate and excessive candidate orders are normalized.
   *
   * Given: candidate order selection returns duplicates and more rows than the batch limit.
   * When: ecommerce order proceed handles requested cancellations.
   * Then: renewal is stopped once for each order in the bounded batch.
   */
  it("Then: stops renewal once for each order in the bounded batch", async () => {
    const orders: any[] = Array.from(
      { length: ECOMMERCE_ORDER_PROCEED_BATCH_LIMIT + 5 },
      (_, index) => ({
        id: `order-${index + 1}`,
        status: "requested_cancelation",
        ordersToProducts: [],
      }),
    );

    const { service } = createService({
      candidateOrders: [orders[0], ...orders],
      relationFindResults: [
        orders.map(({ id }) => ({
          subjectId: "subject-1",
          ecommerceModuleOrderId: id,
        })),
      ],
    });
    service.modules.ecommerce.order.findByIdExtended = jest.fn(async ({ id }) =>
      orders.find((order) => order.id === id),
    );
    const stopRenewal = jest.fn().mockResolvedValue(undefined);
    service.modules.ecommerce.order.stopSubscriptionRenewal = stopRenewal;

    await service.execute({});

    expect(stopRenewal.mock.calls.map(([{ id }]) => id).sort()).toEqual(
      orders
        .slice(0, ECOMMERCE_ORDER_PROCEED_BATCH_LIMIT)
        .map(({ id }) => id)
        .sort(),
    );
  });

  /**
   * BDD Scenario: concurrent lifecycle execution skips an order already in progress.
   *
   * Given: another request is already processing the selected order in the singleton service.
   * When: ecommerce order proceed selects the same order again.
   * Then: the order is completed by a single lifecycle update.
   */
  it("Then: skips an order whose lifecycle processing is already in progress", async () => {
    const order = {
      id: "order-1",
      status: "delivered",
      checkoutAttributesByCurrency: { type: "one_off" },
      ordersToProducts: [],
    };
    const { service, subjectsToEcommerceModuleOrdersFind } = createService({
      candidateOrders: [order],
      relationFindResults: [],
    });
    subjectsToEcommerceModuleOrdersFind.mockResolvedValue([
      {
        id: "relation-1",
        subjectId: "subject-1",
        ecommerceModuleOrderId: order.id,
      },
    ]);
    service.modules.ecommerce.order.findByIdExtended = jest
      .fn()
      .mockResolvedValue(order);

    let releaseUpdate!: () => void;
    const pendingUpdate = new Promise<void>((resolve) => {
      releaseUpdate = resolve;
    });
    const update = jest.fn(async ({ data }) => Object.assign(order, data));
    const updateStarted = new Promise<void>((resolve) => {
      update.mockImplementationOnce(async ({ data }) => {
        resolve();
        await pendingUpdate;
        return Object.assign(order, data);
      });
    });
    service.modules.ecommerce.order.update = update;

    const firstExecution = service.execute({});
    try {
      await Promise.race([updateStarted, firstExecution]);
      expect(update).toHaveBeenCalledTimes(1);
      await service.execute({});
      expect(order.status).toBe("delivered");
      expect(update).toHaveBeenCalledTimes(1);
    } finally {
      releaseUpdate();
      await firstExecution;
    }

    expect(order.status).toBe("completed");
    expect(mockSubjectProductCheckout).not.toHaveBeenCalled();
  });
});

describe("bounded fair order scheduling", () => {
  it.each([
    [false, "paid"],
    [true, "paid"],
    [false, "expired"],
    [true, "expired"],
  ] as const)(
    "continues scanning both queues with more than 100 unchanged candidates, scoped=%s backlog=%s",
    async (scoped, backlog) => {
      const otherStatus = backlog === "paid" ? "expired" : "paid";
      const dataset: any[] = Array.from({ length: 151 }, (_, index) => ({
        id: `order-${String(index).padStart(4, "0")}`,
        status: index < 150 ? backlog : otherStatus,
        subscriptionPeriodInvoiceId:
          (index < 150 ? backlog : otherStatus) === "expired"
            ? `invoice-${index}`
            : null,
        updatedAt: new Date(2026, 0, 1, 0, index),
        ordersToProducts: [],
      }));
      const links = dataset.map((order) => ({
        id: `link-${order.id}`,
        subjectId: "subject",
        ecommerceModuleOrderId: order.id,
      }));
      const { service } = createService();
      const find = jest.fn(async (props: any) => {
        const filters = props.params.filters.and;
        return dataset
          .filter((order) =>
            filters.every((filter: any) =>
              filter.column === "status"
                ? filter.value.includes(order.status)
                : filter.column === "id" && filter.method === "inArray"
                  ? filter.value.includes(order.id)
                  : filter.column === "id" && filter.method === "gt"
                    ? order.id > filter.value
                    : true,
            ),
          )
          .sort((a, b) => a.id.localeCompare(b.id))
          .slice(0, props.params.limit);
      });
      service.modules.ecommerce.order.find = find;
      service.modules.ecommerce.order.findByIdExtended = jest.fn(
        async ({ id }) => dataset.find((order) => order.id === id),
      );
      service.module.subjectsToEcommerceModuleOrders.find = jest.fn(
        async (props: any) => {
          const selected = props.params.filters.and.find(
            (filter: any) => filter.column === "ecommerceModuleOrderId",
          );
          return selected
            ? links.filter((link) =>
                selected.value.includes(link.ecommerceModuleOrderId),
              )
            : links.slice(
                props.params.offset,
                props.params.offset + props.params.limit,
              );
        },
      ) as any;
      const paid = jest
        .spyOn(service, "fromPaidStatus")
        .mockResolvedValue(undefined);
      const renewal = jest.fn().mockResolvedValue({});
      (service as any).ecommerceOrderRenewal = renewal;
      const processedIds = () => [
        ...paid.mock.calls.map(([props]) => props.order.id),
        ...renewal.mock.calls.map(([props]) => props.orderId),
      ];
      await service.execute(scoped ? { subjectId: "subject" } : {});
      expect(processedIds()).toContain("order-0150");
      expect(processedIds()).toHaveLength(ECOMMERCE_ORDER_PROCEED_BATCH_LIMIT);
      paid.mockClear();
      renewal.mockClear();
      await service.execute(scoped ? { subjectId: "subject" } : {});
      expect(processedIds()).toContain("order-0149");
      expect(processedIds().length).toBeLessThanOrEqual(
        ECOMMERCE_ORDER_PROCEED_BATCH_LIMIT,
      );
    },
  );
});

describe("Given: delivered subscription order without invoice context", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  /**
   * BDD Scenario: delivered subscription orders can lack reusable invoice context.
   *
   * Given: a delivered subscription order has one-off payment intent data but no invoices.
   * When: delivered order processing completes the order.
   * Then: the order is completed without indexing missing invoice data or creating renewal checkout.
   */
  it("Then: expires the period without creating a follow-up checkout", async () => {
    const owner = {
      subjectId: "subject-1",
      ecommerceModuleOrderId: "order-1",
    };
    const { service } = createService({ relationFindResults: [[owner]] });
    service.modules.ecommerce.order.findByIdExtended = jest
      .fn()
      .mockResolvedValue({
        id: "order-1",
        status: "delivered",
        checkoutAttributesByCurrency: {
          type: "subscription",
        },
        ordersToBillingModulePaymentIntents: [
          {
            billingModulePaymentIntent: {
              status: "succeeded",
              type: "one_off",
              paymentIntentsToCurrencies: [
                {
                  currency: {
                    id: "currency-1",
                  },
                },
              ],
              paymentIntentsToInvoices: [],
            },
          },
        ],
        ordersToProducts: [
          {
            productId: "product-1",
            product: { id: "product-1", slug: "paid-subscription" },
          },
        ],
        ordersToFileStorageModuleFiles: [],
      });

    await expect(
      service.delivered({
        order: { id: "order-1" },
        subjectToEcommerceModuleOrder: owner,
      }),
    ).resolves.toBeUndefined();

    expect(mockEcommerceOrderUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "expired",
        }),
        id: "order-1",
      }),
    );
    expect(mockSubjectProductCheckout).not.toHaveBeenCalled();
  });
});

describe("Given: an expired Telegram Stars subscription order", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  /**
   * BDD Scenario: a period paid with a one-off Telegram Stars payment expires.
   *
   * Given: an expired subscription order has one product, one currency, one Telegram Stars invoice, and one Telegram chat.
   * When: delivered order processing completes the expired order.
   * Then: it expires the order without creating a successor checkout.
   */
  it("Then: expires the period and leaves successor preparation to the owner scheduler", async () => {
    const owner = {
      subjectId: "subject-1",
      ecommerceModuleOrderId: "order-1",
    };
    const { service } = createService({
      relationFindResults: [[owner]],
      socialModuleProfilesToChats: [
        {
          profileId: "profile-1",
          chatId: "chat-1",
        },
      ],
      socialModuleChats: [
        {
          id: "chat-1",
          sourceSystemId: "telegram-account-1",
          variant: "telegram",
        },
      ],
    });

    service.modules.ecommerce.order.findByIdExtended = jest
      .fn()
      .mockResolvedValue({
        id: "order-1",
        status: "delivered",
        checkoutAttributesByCurrency: {
          type: "subscription",
          interval: "hour",
        },
        ordersToBillingModulePaymentIntents: [
          {
            billingModulePaymentIntent: {
              status: "succeeded",
              type: "one_off",
              paymentIntentsToCurrencies: [
                {
                  currency: {
                    id: "currency-telegram-star",
                    slug: "telegram-star",
                  },
                },
              ],
              paymentIntentsToInvoices: [
                {
                  invoice: {
                    id: "invoice-1",
                    provider: "telegram-star",
                  },
                },
              ],
            },
          },
        ],
        ordersToProducts: [
          {
            productId: "product-1",
            product: { id: "product-1", slug: "paid-subscription" },
          },
        ],
        ordersToFileStorageModuleFiles: [],
      });

    await service.delivered({
      order: { id: "order-1" },
      subjectToEcommerceModuleOrder: owner,
    });

    expect(mockEcommerceOrderUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "expired",
        }),
        id: "order-1",
      }),
    );
    expect(mockSubjectProductCheckout).not.toHaveBeenCalled();
  });
});

it("completes scoped formula work once through the common CRM completion callback", async () => {
  const task = {
    id: "task",
    customerId: "buyer",
    storeId: "store",
    orderId: "order",
    stageId: "manager-review",
    status: "closed",
    outcome: "completed",
  } as const;
  let work = {
    kind: "individual-service",
    paymentMode: "metered",
    workTariff: {},
    files: [],
    state: "in-progress",
    orderId: task.orderId,
    storeId: task.storeId,
    customerId: task.customerId,
    taskId: task.id,
  };
  const update = jest.fn();
  const patchFulfillment = jest.fn(
    (_id: string, patch: Partial<typeof work>) => {
      work = { ...work, ...patch };
    },
  );
  const owners = jest
    .fn()
    .mockResolvedValue([
      { subjectId: "stranger", ecommerceModuleOrderId: task.orderId },
    ]);
  const orderService = {
    findById: async () => ({ status: "delivering" }),
    update,
    repository: {
      withLifecycleLock: (_id: string, run: () => unknown) => run(),
      fulfillmentForOrder: async () => work,
      patchFulfillment,
    },
  };
  const orderWork = new OrderWork(orderService as never);
  jest.spyOn(orderWork, "currentPricing").mockResolvedValue({
    workPricing: {
      mode: "metered",
      currencyId: "currency",
      formula: "cost",
      reserveUsd: "5",
    } as never,
  });
  const service = new Service({
    module: { subjectsToEcommerceModuleOrders: { find: owners } },
    modules: {
      ecommerce: {
        order: {
          ...orderService,
          paymentIntent: PaymentIntent.prototype,
          work: orderWork,
        },
      },
    },
  } as never);
  await service.completeDeliveredTask(task as never);
  expect(update).not.toHaveBeenCalled();
  expect(patchFulfillment).not.toHaveBeenCalled();
  owners.mockResolvedValue([
    { subjectId: task.customerId, ecommerceModuleOrderId: task.orderId },
  ]);
  await service.completeDeliveredTask({
    ...task,
    storeId: "other-store",
  } as never);
  expect(update).not.toHaveBeenCalled();
  expect(patchFulfillment).not.toHaveBeenCalled();
  await service.completeDeliveredTask(task as never);
  expect(work.state).toBe("completed");
  await service.completeDeliveredTask(task as never);
  expect(update).toHaveBeenCalledTimes(1);
  expect(update).toHaveBeenCalledWith({
    id: task.orderId,
    data: { type: "history", status: "completed" },
  });
  expect(patchFulfillment).toHaveBeenCalledTimes(1);
  expect(patchFulfillment).toHaveBeenCalledWith(
    task.orderId,
    expect.objectContaining({ state: "completed" }),
  );
  expect(work.state).toBe("completed");
});

it.each(["stripe", "dummy"])(
  "fulfills only orders covered by a confirmed %s invoice",
  async (provider) => {
    const invoice = { id: "invoice", provider, status: "paid" };
    const links = jest.fn().mockResolvedValue([{ paymentIntentId: "intent" }]);
    const allocations = jest
      .fn()
      .mockResolvedValue([{ orderId: "top-up" }, { orderId: "top-up" }]);
    const { service } = createService({
      relationFindResults: [
        [{ subjectId: "buyer", ecommerceModuleOrderId: "top-up" }],
      ],
    });
    const order = {
      id: "top-up",
      type: "history",
      status: "paid",
      checkoutAttributesByCurrency: { type: "one_off" },
      ordersToProducts: [{ productId: "product" }],
      ordersToBillingModulePaymentIntents: [
        {
          billingModulePaymentIntent: {
            id: "intent",
            status: "succeeded",
            paymentIntentsToInvoices: [{ invoice }],
          },
        },
      ],
    };
    const grant = jest.fn().mockResolvedValue(undefined);
    service.module.subjectsToRoles.create = grant;
    service.module.role.module.rolesToEcommerceModuleProducts.find = jest
      .fn()
      .mockResolvedValue([
        { ecommerceModuleProductId: "product", roleId: "purchased-role" },
      ]);
    service.modules.billing.paymentIntentsToInvoices.find = links;
    Object.assign(service.modules.ecommerce.order, {
      ordersToBillingModulePaymentIntents: { findSelection: allocations },
      findByIdExtended: jest.fn().mockResolvedValue(order),
      update: jest.fn(async ({ data }) => Object.assign(order, data)),
    });
    mockEcommerceOrderCheck.mockClear();
    await service.fulfillConfirmedCheckout(
      "buyer",
      ["top-up", "unpaid"],
      [{ ...invoice, status: "open" } as any],
    );
    expect(grant).not.toHaveBeenCalled();
    expect(order.status).toBe("paid");
    expect(mockEcommerceOrderCheck).not.toHaveBeenCalled();
    await service.fulfillConfirmedCheckout(
      "buyer",
      ["top-up", "unpaid"],
      [invoice as any],
    );
    expect(allocations).toHaveBeenCalledWith({
      params: {
        filters: {
          and: [
            {
              column: "billingModulePaymentIntentId",
              method: "inArray",
              value: ["intent"],
            },
            {
              column: "orderId",
              method: "inArray",
              value: ["top-up", "unpaid"],
            },
          ],
        },
      },
    });
    expect(mockEcommerceOrderCheck.mock.calls).toEqual([
      [expect.objectContaining({ id: "top-up" })],
    ]);
    expect(grant.mock.calls).toEqual([
      [{ data: { subjectId: "buyer", roleId: "purchased-role" } }],
    ]);
    expect(order.status).toBe("approving");
  },
);
