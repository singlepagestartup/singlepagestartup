/**
 * BDD Suite: RBAC ecommerce order proceed bounded query contract.
 *
 * Given: the RBAC ecommerce order proceed service has mocked module services.
 * When: scoped and unscoped proceed checks are executed.
 * Then: candidate order and relation queries stay bounded and preserve subject scope.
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
    notify: (...args: unknown[]) => mockSubjectNotify(...args),
  },
}));

import { Service as PaymentIntent } from "@sps/billing/models/payment-intent/backend/app/api/src/lib/service";
import {
  ECOMMERCE_ORDER_PROCEED_BATCH_LIMIT,
  ECOMMERCE_ORDER_PROCEED_STATUSES,
  Service,
} from "./proceed";
import { Service as OrderWork } from "@sps/ecommerce/models/order/backend/app/api/src/lib/service/singlepage/work";
import { Service as PeriodService } from "@sps/ecommerce/models/order/backend/app/api/src/lib/service/singlepage/subscription-period";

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
    const { service, order } = lifecycle("paid", false, false);
    order().ordersToBillingModulePaymentIntents[0].billingModulePaymentIntent.status =
      "processing";
    await service.execute({});
    await service.execute({});
    expect(mockSubjectsToRolesCreate).not.toHaveBeenCalled();
    expect(order().status).toBe("paid");
    expect(mockLoggerError).toHaveBeenCalledTimes(1);
  });

  it.each([true, false])(
    "grants a one-off product without a provider invoice only for the buyer's posted wallet purchase (%s)",
    async (posted) => {
      const { service, order } = lifecycle("paid", false, false);
      order().checkoutAttributesByCurrency = { type: "one_off", amount: 100 };
      order().ordersToBillingModulePaymentIntents = [];
      const purchase = jest
        .spyOn(
          service.modules.ecommerce.order.walletSettlement,
          "hasPostedPurchase",
        )
        .mockResolvedValue(posted);
      await service.execute({ subjectId: "subject" });
      expect(purchase).toHaveBeenCalledWith(
        "subscription",
        expect.any(Function),
      );
      expect(mockSubjectsToRolesCreate).toHaveBeenCalledTimes(posted ? 1 : 0);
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
    ({ type, kind, status, grants }) => {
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
      return f.service.execute({ subjectId: "subject" }).then(() => {
        expect(f.grants()).toHaveLength(grants);
        expect(f.grants().map((grant) => grant.variant)).not.toContain(
          "permanent",
        );
      });
    },
  );

  it.each(["delivering", "requested_cancelation", "paid", "delivered"])(
    "does not regrant or reactivate revoked %s orders even with a new paid invoice",
    async (status) => {
      const { service, accept, order, grants } = lifecycle(status, false);
      await service.execute({ subjectId: "subject" });
      expect(mockSubjectsToRolesCreate).not.toHaveBeenCalled();
      expect(mockSubjectProductCheckout).not.toHaveBeenCalled();
      expect(accept).not.toHaveBeenCalled();
      expect(grants()).toEqual([]);
      expect(order().subscriptionPeriodInvoiceId).toBe("invoice-a");
      expect(order().subscriptionPeriodEndsAt).toEqual(
        new Date("2026-10-23T10:00:00Z"),
      );
    },
  );

  it("does not repair legacy delivering rows without a role or accepted period", async () => {
    const { service, accept, order } = lifecycle("delivering", false, false);
    await service.execute({ subjectId: "subject" });
    expect(mockSubjectsToRolesCreate).not.toHaveBeenCalled();
    expect(accept).not.toHaveBeenCalled();
    expect(order().subscriptionPeriodInvoiceId).toBeNull();
  });

  it("keeps the accepted period unchanged when another open or confirmed invoice is attached", async () => {
    const open = lifecycle("delivering", true, true, "open");
    await open.service.execute({ subjectId: "subject" });
    expect(open.order().subscriptionPeriodInvoiceId).toBe("invoice-a");
    const paid = lifecycle("delivering", true);
    await paid.service.execute({ subjectId: "subject" });
    expect(paid.order().subscriptionPeriodInvoiceId).toBe("invoice-a");
    expect(paid.order().subscriptionPeriodEndsAt).toEqual(
      new Date("2026-10-23T10:00:00Z"),
    );
    expect(mockSubjectsToRolesCreate).not.toHaveBeenCalled();
  });

  it("does not reuse an accepted Order even after a second payment intent succeeds", async () => {
    const { service, order, accept } = lifecycle("delivering", true);
    const links = order().ordersToBillingModulePaymentIntents;
    const first = links[0].billingModulePaymentIntent;
    const renewal = {
      ...first,
      id: "renewal",
      status: "processing",
      paymentIntentsToInvoices: first.paymentIntentsToInvoices.splice(1),
    };
    links.push({ billingModulePaymentIntent: renewal });
    await service.execute({ subjectId: "subject" });
    expect(order().subscriptionPeriodInvoiceId).toBe("invoice-a");
    expect(accept).not.toHaveBeenCalled();
    renewal.status = "succeeded";
    await service.execute({ subjectId: "subject" });
    await service.execute({ subjectId: "subject" });
    expect(order().subscriptionPeriodInvoiceId).toBe("invoice-a");
    expect(accept).not.toHaveBeenCalled();
  });

  it("allows a new explicit purchase to issue its first role and activate its first period", async () => {
    const { service, order, grants } = lifecycle("paid", false, false);
    await service.execute({ subjectId: "subject" });
    expect(mockSubjectsToRolesCreate).toHaveBeenCalledTimes(1);
    expect(grants()).toHaveLength(1);
    expect(order().status).toBe("delivering");
    expect(order().subscriptionPeriodInvoiceId).toBe("invoice-b");
    expect(order().subscriptionPeriodEndsAt).toEqual(
      new Date("2026-10-24T10:00:00Z"),
    );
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
    expect(order().subscriptionPeriodInvoiceId).toBeNull();
  });

  it("uses the fresh Order instead of stale paid candidate data when a grant has been revoked", async () => {
    const { service, order } = lifecycle("delivering", false);
    (service.modules.ecommerce.order.find as jest.Mock).mockResolvedValue([
      { ...order(), status: "paid", subscriptionPeriodInvoiceId: null },
    ]);
    await service.execute({ subjectId: "subject" });
    expect(mockSubjectsToRolesCreate).not.toHaveBeenCalled();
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
    const { service, order } = lifecycle("delivered", true, true, "open");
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
    expect(mockSubjectProductCheckout).not.toHaveBeenCalled();
  });

  it.each(["expired", "paid", "delivering"])(
    "never revives explicitly revoked %s Orders even after a Role is recreated",
    async (status) => {
      const { service, order, accept } = lifecycle(status, true);
      order().subscriptionRevokedAt = new Date("2026-10-23T09:00:00Z");
      await service.execute({ subjectId: "subject" });
      expect(accept).not.toHaveBeenCalled();
      expect(order().subscriptionPeriodInvoiceId).toBe("invoice-a");
      expect(mockSubjectsToRolesCreate).not.toHaveBeenCalled();
    },
  );

  it.each(["active", "expired", "unowned", "missing-role", "revoked"])(
    "preserves a shared grant only for another owned active valid subscription: %s",
    async (kind) => {
      const { service, order } = lifecycle("delivered", true, true, "open");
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
      service.modules.ecommerce.ordersToProducts.find = jest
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
      if (kind === "active")
        expect(mockSubjectsToRolesDelete).not.toHaveBeenCalled();
      else
        expect(mockSubjectsToRolesDelete).toHaveBeenCalledWith(
          expect.objectContaining({ id: "grant" }),
        );
      expect(mockSubjectsToRolesCreate).not.toHaveBeenCalled();
    },
  );

  it("cancels one exact Order without globally revoking an expired Order sharing its Role", async () => {
    const cancel = lifecycle("canceling", true);
    const revoke = jest.fn(async () => {
      cancel.order().subscriptionRevokedAt = new Date();
      return cancel.order();
    });
    cancel.service.modules.ecommerce.order.revokeSubscription = revoke;
    const genericDelete = jest.spyOn(
      cancel.service.module.subjectsToRoles,
      "delete",
    );
    await cancel.service.execute({ subjectId: "subject" });
    expect(revoke).toHaveBeenCalledWith({ id: "subscription" });
    expect(genericDelete).not.toHaveBeenCalled();
    expect(mockSubjectsToRolesDelete).toHaveBeenCalledWith({
      id: "grant",
      subjectId: "subject",
      orderId: "subscription",
    });
    expect(cancel.order().status).toBe("canceled");
    const previouslyExpired = lifecycle("expired", false);
    await previouslyExpired.service.execute({ subjectId: "subject" });
    expect(previouslyExpired.order().subscriptionRevokedAt).toBeUndefined();
    expect(previouslyExpired.order().status).toBe("expired");
    expect(previouslyExpired.order().subscriptionPeriodInvoiceId).toBe(
      "invoice-a",
    );
  });

  it.each(["one_off", "subscription"])(
    "preserves existing Roles when canceling an unfulfilled %s purchase",
    async (type) => {
      const { service, order, grants } = lifecycle("canceling", true, false);
      order().checkoutAttributesByCurrency.type = type;
      const revoke = jest.fn();
      service.modules.ecommerce.order.revokeSubscription = revoke;
      await service.execute({ subjectId: "subject" });
      expect(order().status).toBe("canceled");
      expect(grants()).toEqual([
        { id: "grant", roleId: "subscriber", subjectId: "subject" },
      ]);
      expect(revoke).not.toHaveBeenCalled();
      expect(mockSubjectsToRolesDelete).not.toHaveBeenCalled();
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
        ordersToProducts: { find: jest.fn().mockResolvedValue([]) },
        order: {
          paymentIntent: PaymentIntent.prototype,
          receipts: {
            pending: jest.fn().mockResolvedValue([]),
            queueNotification: jest.fn(),
            finishNotification: jest.fn(),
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
      await f.service.execute({ subjectId: "subject" });
      await f.fulfill(first);
      await f.fulfill(second);
      expect(f.grants()).toHaveLength(1);
      expect(f.orders.get("original")).toMatchObject({
        status: "requested_cancelation",
        subscriptionPeriodInvoiceId: "original-invoice",
        subscriptionPeriodEndsAt: new Date("2026-10-24T10:00:00Z"),
      });
      expect(f.orders.get("retry")).toMatchObject({
        status: "delivering",
        subscriptionPeriodInvoiceId: "retry-invoice",
        subscriptionPeriodEndsAt: new Date("2026-10-24T10:00:00Z"),
      });
      expect(
        f.service.modules.ecommerce.order.stopSubscriptionRenewal,
      ).toHaveBeenCalledWith({ id: "original" });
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
    await f.fulfill("original");
    (
      f.service.modules.ecommerce.order.stopSubscriptionRenewal as jest.Mock
    ).mockRejectedValueOnce(new Error("Provider unavailable"));
    await f.fulfill("retry");
    expect(f.orders.get("original").status).toBe("requested_cancelation");
    await f.service.execute({ subjectId: "subject" });
    expect(
      f.service.modules.ecommerce.order.stopSubscriptionRenewal,
    ).toHaveBeenCalledTimes(2);
    expect(f.grants()).toHaveLength(1);
  });
});

describe("Given: unscoped RBAC ecommerce order proceed execution", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  /**
   * BDD Scenario: unscoped candidate orders are selected before relations.
   *
   * Given: the unscoped candidate order query returns no orders.
   * When: ecommerce order proceed runs without a subject id.
   * Then: the first query uses actionable statuses, batch limit, and stable ID ordering.
   */
  it("Then: selects actionable orders with a fixed deterministic batch", async () => {
    const {
      ecommerceModuleOrderFind,
      service,
      subjectsToEcommerceModuleOrdersFind,
    } = createService();

    await service.execute({});

    expect(ecommerceModuleOrderFind).toHaveBeenCalledWith({
      params: {
        filters: {
          and: [
            {
              column: "status",
              method: "inArray",
              value: ["paid", "delivered", "canceling"],
            },
          ],
        },
        limit: ECOMMERCE_ORDER_PROCEED_BATCH_LIMIT,
        orderBy: {
          and: [
            {
              column: "id",
              method: "asc",
            },
          ],
        },
      },
    });
    expect(subjectsToEcommerceModuleOrdersFind).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario: unscoped relation lookup is bounded by selected order ids.
   *
   * Given: candidate order selection returns two actionable orders.
   * When: ecommerce order proceed runs without a subject id.
   * Then: relation lookup runs after order selection and receives only those order ids.
   */
  it("Then: fetches relations after candidate orders by selected order ids", async () => {
    const {
      ecommerceModuleOrderFind,
      service,
      subjectsToEcommerceModuleOrdersFind,
    } = createService({
      candidateOrders: [
        { id: "order-1", status: "paid" },
        { id: "order-2", status: "delivering" },
      ],
      relationFindResults: [[]],
    });

    await service.execute({});

    expect(subjectsToEcommerceModuleOrdersFind).toHaveBeenCalledWith({
      params: {
        filters: {
          and: [
            {
              column: "ecommerceModuleOrderId",
              method: "inArray",
              value: ["order-1", "order-2"],
            },
          ],
        },
      },
    });
    expect(ecommerceModuleOrderFind.mock.invocationCallOrder[0]).toBeLessThan(
      subjectsToEcommerceModuleOrdersFind.mock.invocationCallOrder[0],
    );
    expect(subjectsToEcommerceModuleOrdersFind).not.toHaveBeenCalledWith({});
  });

  /**
   * BDD Scenario: duplicate and excessive candidate orders are normalized.
   *
   * Given: candidate order selection returns duplicates and more rows than the batch limit.
   * When: ecommerce order proceed prepares the relation handoff.
   * Then: relation ids are deduped and capped at the configured batch size.
   */
  it("Then: dedupes selected order ids and caps relation inArray size", async () => {
    const candidateOrders = [
      { id: "order-1", status: "paid" },
      { id: "order-1", status: "paid" },
      ...Array.from(
        { length: ECOMMERCE_ORDER_PROCEED_BATCH_LIMIT + 5 },
        (_, index) => ({
          id: `order-${index + 2}`,
          status: "paid",
        }),
      ),
    ];

    const { service, subjectsToEcommerceModuleOrdersFind } = createService({
      candidateOrders,
      relationFindResults: [[]],
    });

    await service.execute({});

    const selectedOrderIds =
      subjectsToEcommerceModuleOrdersFind.mock.calls[0][0].params.filters.and[0]
        .value;

    expect(selectedOrderIds).toHaveLength(ECOMMERCE_ORDER_PROCEED_BATCH_LIMIT);
    expect(new Set(selectedOrderIds).size).toBe(selectedOrderIds.length);
    expect(selectedOrderIds).not.toContain(
      `order-${ECOMMERCE_ORDER_PROCEED_BATCH_LIMIT + 2}`,
    );
  });

  /**
   * BDD Scenario: concurrent lifecycle execution skips an order already in progress.
   *
   * Given: another request is already processing the selected order in the singleton service.
   * When: ecommerce order proceed selects the same order again.
   * Then: no order relations or lifecycle side effects are executed by the second request.
   */
  it("Then: skips an order whose lifecycle processing is already in progress", async () => {
    const { service, subjectsToEcommerceModuleOrdersFind } = createService({
      candidateOrders: [{ id: "order-1", status: "delivered" }],
      relationFindResults: [
        [
          {
            id: "relation-1",
            subjectId: "subject-1",
            ecommerceModuleOrderId: "order-1",
          },
        ],
      ],
    });

    (service as any).processingOrderIds.add("order-1");

    await service.execute({});

    expect(subjectsToEcommerceModuleOrdersFind).toHaveBeenCalledTimes(1);
    expect(mockEcommerceOrderUpdate).not.toHaveBeenCalled();
    expect(mockSubjectProductCheckout).not.toHaveBeenCalled();
  });
});

describe("Given: scoped RBAC ecommerce order proceed execution", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  /**
   * BDD Scenario: scoped relation lookup remains subject constrained.
   *
   * Given: a subject id is provided to ecommerce order proceed.
   * When: the subject has no order relations.
   * Then: the relation lookup filters by subject id and no unscoped order batch runs.
   */
  it("Then: filters the initial relation lookup by subject id", async () => {
    const {
      ecommerceModuleOrderFind,
      service,
      subjectsToEcommerceModuleOrdersFind,
    } = createService({
      relationFindResults: [[]],
    });

    await service.execute({ subjectId: "subject-1" });

    expect(subjectsToEcommerceModuleOrdersFind).toHaveBeenCalledWith({
      params: {
        filters: {
          and: [
            {
              column: "subjectId",
              method: "eq",
              value: "subject-1",
            },
          ],
        },
        limit: ECOMMERCE_ORDER_PROCEED_BATCH_LIMIT,
        offset: 0,
        orderBy: { and: [{ column: "id", method: "asc" }] },
      },
    });
    expect(ecommerceModuleOrderFind).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario: scoped relation handoff includes subject and selected orders.
   *
   * Given: a subject has duplicate order relations and one selected candidate order.
   * When: ecommerce order proceed resolves relations for processing.
   * Then: the bounded relation lookup includes subject id and selected order id filters.
   */
  it("Then: keeps subject id on the bounded relation lookup", async () => {
    const { service, subjectsToEcommerceModuleOrdersFind } = createService({
      candidateOrders: [{ id: "order-1", status: "paid" }],
      relationFindResults: [
        [
          {
            id: "relation-1",
            subjectId: "subject-1",
            ecommerceModuleOrderId: "order-1",
          },
          {
            id: "relation-2",
            subjectId: "subject-1",
            ecommerceModuleOrderId: "order-1",
          },
        ],
        [],
      ],
    });

    await service.execute({ subjectId: "subject-1" });

    expect(subjectsToEcommerceModuleOrdersFind.mock.calls[1][0]).toEqual({
      params: {
        filters: {
          and: [
            {
              column: "subjectId",
              method: "eq",
              value: "subject-1",
            },
            {
              column: "ecommerceModuleOrderId",
              method: "inArray",
              value: ["order-1"],
            },
          ],
        },
      },
    });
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
      if (scoped)
        expect(find.mock.calls[0][0].params.filters.and[0].value).toHaveLength(
          151,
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
    const { service } = createService();
    jest
      .spyOn(service as any, "freshLifecycleProps")
      .mockImplementation(async (props: any) => props);

    await expect(
      service.delivered({
        order: {
          id: "order-1",
          status: "delivered",
        } as any,
        extendedOrder: {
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
        } as any,
        subjectToEcommerceModuleOrder: {
          subjectId: "subject-1",
          ecommerceModuleOrderId: "order-1",
        },
        existingRolesIds: [],
        productsRolesIds: [],
        subjectsToRoles: [],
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
   * BDD Scenario: a completed one-off Telegram Stars payment is renewed.
   *
   * Given: an expired subscription order has one product, one currency, one Telegram Stars invoice, and one Telegram chat.
   * When: delivered order processing completes the expired order.
   * Then: it creates a new checkout for the same product and Telegram account so the billing provider can send a new invoice.
   */
  it("Then: expires the period and leaves successor preparation to the owner scheduler", async () => {
    const { service } = createService({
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

    jest
      .spyOn(service as any, "freshLifecycleProps")
      .mockImplementation(async (props: any) => props);
    await service.delivered({
      order: {
        id: "order-1",
        status: "delivered",
      } as any,
      extendedOrder: {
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
      } as any,
      subjectToEcommerceModuleOrder: {
        subjectId: "subject-1",
        ecommerceModuleOrderId: "order-1",
      },
      existingRolesIds: [],
      productsRolesIds: [],
      subjectsToRoles: [],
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
  owners.mockResolvedValue([
    { subjectId: task.customerId, ecommerceModuleOrderId: task.orderId },
  ]);
  await service.completeDeliveredTask({
    ...task,
    storeId: "other-store",
  } as never);
  expect(update).not.toHaveBeenCalled();
  await service.completeDeliveredTask(task as never);
  await service.completeDeliveredTask(task as never);
  expect(update).toHaveBeenCalledTimes(1);
  expect(update).toHaveBeenCalledWith({
    id: task.orderId,
    data: { type: "history", status: "completed" },
  });
  expect(patchFulfillment).toHaveBeenCalledTimes(1);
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
    const service = new Service({
      repository: {
        withOrderDelivery: (_scope: unknown, run: () => Promise<unknown>) =>
          run(),
      },
      modules: {
        billing: { paymentIntentsToInvoices: { find: links } },
        ecommerce: {
          order: { ordersToBillingModulePaymentIntents: { find: allocations } },
        },
      },
    } as any);
    const fulfill = jest
      .spyOn(service, "fulfillPaidOrderInTransaction")
      .mockResolvedValue(undefined);
    await service.fulfillConfirmedCheckout(
      "buyer",
      ["top-up", "unpaid"],
      [{ ...invoice, status: "open" } as any],
    );
    expect(fulfill).not.toHaveBeenCalled();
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
    expect(fulfill.mock.calls).toEqual([
      [{ subjectId: "buyer", orderId: "top-up" }],
    ]);
  },
);
