/**
 * BDD Suite: atomic open-cart product uniqueness.
 *
 * Given: isolated Subjects and a Product in PostgreSQL.
 * When: independent service instances add the same Product concurrently or a graph write fails.
 * Then: one open cart survives, failures roll back, and history and other Subjects remain independent.
 */
import { purgeFixture } from "../../../../../../../../../../../../../../../tools/testing/purge-fixture";
import { randomUUID } from "node:crypto";
import { createAppAssembly, CRUDService } from "@sps/shared-backend-api";
import {
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { KV_PROVIDER } from "@sps/shared-utils";
import { Provider as KvProvider } from "@sps/providers-kv";
import { Service as StoreOffers } from "@sps/ecommerce/relations/stores-to-products/backend/app/api/src/lib/service";
import { createService as createPaymentAllocations } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/app/api/src/lib/bootstrap";
import { createService as createOrderLines } from "@sps/ecommerce/relations/orders-to-products/backend/app/api/src/lib/bootstrap";
import { createService as createLineOffers } from "@sps/ecommerce/relations/orders-to-products-to-stores-to-products/backend/app/api/src/lib/bootstrap";
import { createService as createActions } from "@sps/rbac/models/action/backend/app/api/src/lib/bootstrap";
import { Table as Action } from "@sps/rbac/models/action/backend/repository/database";
import { db } from "@sps/providers-db";
import { eq } from "drizzle-orm";
import { Repository as SubjectRepository } from "../../../../../repository";
import { Configuration as SubjectConfiguration } from "../../../../../configuration";
import { configureSubjectRecordAccess } from "../../../../../bootstrap";
import { Service as Create } from "../../../../startup/ecommerce/order/create";
import { Service as FindOpenCart } from "../../../../startup/ecommerce/order/find-open-cart-order-with-product";
import { Service as CartSelection } from "../../../../startup/ecommerce/order/selection";
import {
  purchaseActionId,
  purchaseIdentity,
  purchaseOperationType,
} from "../purchase-attempt";

const paths = {
  product: "@sps/ecommerce/models/product",
  offers: "@sps/ecommerce/relations/stores-to-products",
  payments: "@sps/ecommerce/relations/orders-to-billing-module-payment-intents",
  store: "@sps/ecommerce/models/store",
  currency: "@sps/billing/models/currency",
  order: "@sps/ecommerce/models/order",
  owners: "@sps/rbac/relations/subjects-to-ecommerce-module-orders",
  lines: "@sps/ecommerce/relations/orders-to-products",
  stores: "@sps/ecommerce/relations/stores-to-orders",
  currencies: "@sps/ecommerce/relations/orders-to-billing-module-currencies",
  action: "@sps/rbac/models/action",
  actionOwners: "@sps/rbac/relations/subjects-to-actions",
};

const cleanup: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  jest.restoreAllMocks();
  for (const remove of cleanup.splice(0).reverse()) await remove();
});
afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) {
    kv.client.disconnect();
  }
});

async function fixture() {
  const assembly = createAppAssembly();
  configureSubjectRecordAccess(assembly);
  const suffix = randomUUID();
  const subjects = new SubjectRepository(new SubjectConfiguration(), assembly);
  const subject = await subjects.insert({ slug: `pr264-${suffix}` });
  if (!subject.id) throw new Error("Fixture Subject has no ID");
  cleanup.push(() => purgeFixture(subjects, subject.id));
  const services: Record<string, any> = {};
  for (const [key, path] of Object.entries(paths)) {
    let service: any;
    if (key === "lines") {
      service = createOrderLines(assembly);
    } else if (key === "payments") {
      service = createPaymentAllocations(assembly);
    } else if (key === "action") {
      service = createActions(assembly);
    } else {
      const { Repository } = await import(
        `${path}/backend/app/api/src/lib/repository`
      );
      const { Configuration } = await import(
        `${path}/backend/app/api/src/lib/configuration`
      );
      service = new CRUDService(new Repository(new Configuration(), assembly));
    }
    const repository = service.repository;
    const create = service.create.bind(service);
    service.create = async (props: any) => {
      const entity = await create(props);
      cleanup.push(async () => {
        await purgeFixture(repository, entity.id);
      });
      return entity;
    };
    if (key === "payments") {
      service.lockOffers = (props: { offerIds: string[] }) =>
        repository.lockOffers(props);
    }
    services[key] = service;
  }
  const product = await services.product.create({
    data: { slug: `pr264-${suffix}` },
  });
  const store = await services.store.create({
    data: { slug: `pr264-${suffix}` },
  });
  const currency = await services.currency.create({
    data: { slug: `pr264-${suffix}`, title: "Cart test", symbol: "test" },
  });
  const offer = await services.offers.create({
    data: {
      productId: product.id,
      storeId: store.id,
      sku: `issue414-${suffix}`,
    },
  });
  services.offers.offersForProduct =
    StoreOffers.prototype.offersForProduct.bind(services.offers);
  services.offers.quote = jest.fn(async (input: any) => {
    const offer = await services.offers.findById({ id: input.offerId });
    return {
      ...input,
      productId: offer.productId,
      storeId: offer.storeId,
      amount: "100",
      availableQuantity: null,
      currencyIds: [currency.id],
      serviceOptions: [],
      charges: [],
      issues: [],
      version: "fixture-v1",
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    };
  });
  services.offers.quotesUnderLock = async (_inputs: any[], previews: any[]) =>
    previews;
  const ecommerce = {
    order: Object.create(services.order, {
      ordersToBillingModulePaymentIntents: { value: services.payments },
    }),
    storesToProducts: services.offers,
    ordersToProducts: services.lines,
    storesToOrders: services.stores,
    ordersToBillingModuleCurrencies: services.currencies,
  } as any;
  const find = new FindOpenCart({
    order: ecommerce.order,
    ordersToProducts: ecommerce.ordersToProducts,
    subjectsToEcommerceModuleOrders: services.owners,
  });
  const dependencies: any = {
    isAuthorizedService: {
      canReadRecords: async (_subjectId: string, paths: string[]) =>
        new Set(paths),
    },
    module: {
      subjectsToEcommerceModuleOrders: services.owners,
      subjectsToActions: services.actionOwners,
      action: services.action,
    },
    modules: {
      billing: { currency: services.currency },
      ecommerce,
    },
    ecommerceModuleFindOpenCartOrderWithProduct: find.execute.bind(find),
    ecommerceModuleResolveOrderCurrency: jest
      .fn()
      .mockResolvedValue(currency.id),
  };
  dependencies.ecommerceModuleCartQuote = (props: any) =>
    new CartSelection({ repository: subjects, service: dependencies }).quote(
      props,
    );
  const create = new Create({ repository: subjects, service: dependencies });
  const otherInstance = new Create({
    repository: new SubjectRepository(new SubjectConfiguration(), assembly),
    service: dependencies,
  });
  const props = {
    subjectId: subject.id,
    productId: product.id,
    storeId: store.id,
    quantity: 2,
    billingModuleCurrencyId: currency.id,
  };
  const owners = () =>
    services.owners.find({
      params: {
        filters: {
          and: [{ column: "subjectId", method: "eq", value: subject.id }],
        },
      },
    });
  return {
    create,
    otherInstance,
    props,
    services,
    subjects,
    dependencies,
    owners,
    offer,
    lineOffers: createLineOffers(assembly),
  };
}

it("serializes concurrent adds of the same offer across service instances", async () => {
  const f = await fixture();
  const results = await Promise.allSettled([
    f.create.execute(f.props),
    f.otherInstance.execute(f.props),
    f.create.execute(f.props),
    f.otherInstance.execute(f.props),
  ]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  for (const result of results.filter((r) => r.status === "rejected")) {
    expect(result.reason.message).toBe(
      "Conflict error. Product is already in the cart",
    );
  }
  const links = await f.owners();
  expect(links).toHaveLength(1);
  const orderId = links[0].ecommerceModuleOrderId;
  for (const key of ["lines", "stores", "currencies"]) {
    const rows = await f.services[key].find({
      params: {
        filters: { and: [{ column: "orderId", method: "eq", value: orderId }] },
      },
    });
    expect(rows).toHaveLength(1);
    if (key === "lines") expect(rows[0].quantity).toBe(2);
  }
  f.services.offers.quote.mockResolvedValue({
    currencyIds: [],
    issues: [{ code: "configuration", message: "price removed" }],
  });
  await expect(f.create.execute(f.props)).rejects.toThrow(
    "Conflict error. Product is already in the cart",
  );
  expect(await f.owners()).toHaveLength(1);
});

it("reuses one order graph when the same purchase request reaches two instances", async () => {
  const f = await fixture();
  const requestId = randomUUID();
  const purchase = purchaseIdentity(f.props.subjectId, f.props.productId, {
    provider: "dummy",
    requestId,
    quantity: f.props.quantity,
  })!;
  const props = { ...f.props, purchase };
  const actionId = purchaseActionId(purchase.key);
  cleanup.push(() => db.delete(Action).where(eq(Action.id, actionId)));
  const [first, second] = await Promise.all([
    f.create.execute(props),
    f.otherInstance.execute(props),
  ]);
  expect(second).toEqual(first);
  expect(await f.owners()).toEqual([
    expect.objectContaining({ ecommerceModuleOrderId: first.orderId }),
  ]);
  expect(
    await f.services.action.findOperation({
      id: actionId,
      type: purchaseOperationType,
    }),
  ).toMatchObject({
    payload: {
      type: purchaseOperationType,
      ecommerceModuleOrderId: first.orderId,
      requestFingerprint: purchase.requestFingerprint,
      cartFingerprint: expect.any(String),
    },
    expiresAt: null,
  });
  expect(
    await f.services.actionOwners.find({
      params: {
        filters: {
          and: [{ column: "actionId", method: "eq", value: actionId }],
        },
      },
    }),
  ).toEqual([expect.objectContaining({ subjectId: f.props.subjectId })]);
  expect(
    await f.services.lines.findByIdSelection({ id: first.lineId }),
  ).toMatchObject({
    orderId: first.orderId,
    offerId: f.offer.id,
    quantity: f.props.quantity,
  });
  const storedLine = await f.services.lines.findById({ id: first.lineId });
  expect(storedLine).toMatchObject({
    orderId: first.orderId,
    quantity: f.props.quantity,
  });
  expect(storedLine).not.toHaveProperty("offerId");
  expect(storedLine).not.toHaveProperty("parentLineId");
  const lineOffers = await f.lineOffers.find({
    params: {
      filters: {
        and: [{ column: "orderLineId", method: "eq", value: first.lineId }],
      },
    },
  });
  expect(lineOffers).toEqual([
    expect.objectContaining({ offerId: f.offer.id, variant: "selected" }),
  ]);
  f.services.offers.quote
    .mockClear()
    .mockRejectedValue(new Error("Catalog is offline"));
  await expect(f.otherInstance.execute(props)).resolves.toEqual(first);
  expect(f.services.offers.quote).not.toHaveBeenCalled();
});

it("keeps bank quotes and fulfillment work private in ordinary Order requests", async () => {
  const f = await fixture();
  const privateData = {
    bankQuote: { operationType: "exchange" },
    fulfillmentWork: { expertArchive: [] },
  };
  const order = await f.services.order.create({ data: privateData });
  const updated = await f.services.order.update({
    id: order.id,
    data: privateData,
  });
  for (const field of Object.keys(privateData)) {
    expect(updated).not.toHaveProperty(field);
  }
  await expect(
    f.services.order.find({
      params: {
        filters: {
          and: [
            {
              column: "bankQuote->>operationType",
              method: "eq",
              value: "exchange",
            },
          ],
        },
      },
    }),
  ).rejects.toThrow("Unknown public Order column");
});

it("creates independent carts for separate products at two stores", async () => {
  const f = await fixture();
  const first = await f.create.execute(f.props);
  const store = await f.services.store.create({
    data: { slug: `second-store-${randomUUID()}` },
  });
  const product = await f.services.product.create({
    data: { slug: randomUUID() },
  });
  const offer = await f.services.offers.create({
    data: {
      storeId: store.id,
      productId: product.id,
      sku: randomUUID(),
    },
  });
  const second = await f.create.execute({
    ...f.props,
    productId: product.id,
    storeId: store.id,
    offerId: offer.id,
  });
  expect(second.orderId).not.toBe(first.orderId);
  expect(
    await f.services.lines.findByIdSelection({ id: second.lineId }),
  ).toMatchObject({
    offerId: offer.id,
    productId: product.id,
    parentLineId: null,
  });
  const stores = await f.services.stores.find({
    params: {
      filters: {
        and: [{ column: "orderId", method: "eq", value: second.orderId }],
      },
    },
  });
  expect(stores).toHaveLength(1);
  expect(stores[0].storeId).toBe(store.id);
});

it("keeps contractor delivery attached and counts its stock when buying the same service separately", async () => {
  const f = await fixture();
  const product = await f.services.product.create({
    data: { slug: `delivery-${randomUUID()}`, kind: "service" },
  });
  const contractor = await f.services.store.create({
    data: { slug: `contractor-${randomUUID()}` },
  });
  const offer = await f.services.offers.create({
    data: {
      productId: product.id,
      storeId: contractor.id,
      sku: `delivery-${randomUUID()}`,
      settings: { standalone: true },
    },
  });
  const originalQuote = f.services.offers.quote.getMockImplementation();
  f.services.offers.quote.mockImplementation(async (input: any) => ({
    ...(await originalQuote(input)),
    selectedServices: [{ offerId: offer.id, quantity: 1 }],
    serviceOptions: [{ offerId: randomUUID(), compatibleOfferIds: [offer.id] }],
    charges: [
      {
        offerId: offer.id,
        productId: product.id,
        role: "delivery",
        quantity: 1,
        recurrence: "first",
        availableQuantity: null,
      },
    ],
  }));
  const lockOffers = jest.spyOn(f.services.payments, "lockOffers");
  const result = await f.create.execute(f.props);
  const lines = await f.services.lines.findSelection({
    params: {
      filters: {
        and: [{ column: "orderId", method: "eq", value: result.orderId }],
      },
    },
  });
  expect(lines).toHaveLength(2);
  expect(lines).toContainEqual(
    expect.objectContaining({
      parentLineId: result.lineId,
      productId: product.id,
      offerId: offer.id,
      quantity: 1,
      recurrence: "first",
    }),
  );
  expect(lockOffers).toHaveBeenCalledWith({
    offerIds: [expect.any(String), offer.id],
  });

  f.services.offers.quote.mockImplementation(async (input: any) => ({
    ...(await originalQuote(input)),
    availableQuantity: 2,
  }));
  const standalone = {
    ...f.props,
    productId: product.id,
    storeId: contractor.id,
    offerId: offer.id,
    quantity: 1,
  };
  await expect(
    f.create.execute({ ...standalone, quantity: 2 }),
  ).rejects.toThrow("exceeds available stock (1)");
  const separate = await f.create.execute(standalone);
  expect(separate.orderId).not.toBe(result.orderId);
  expect(
    await f.services.lines.findByIdSelection({ id: separate.lineId }),
  ).toMatchObject({
    orderId: separate.orderId,
    offerId: offer.id,
    parentLineId: null,
  });
  await expect(f.create.execute(standalone)).rejects.toThrow(
    "Product is already in the cart",
  );
});

it("rejects a direct multiple-fulfillment request before creating a cart graph", async () => {
  const f = await fixture();
  const selectedServices: { offerId: string; quantity: number }[] = [];
  for (const method of ["shipping", "pickup"]) {
    const product = await f.services.product.create({
      data: { slug: `${method}-${randomUUID()}`, kind: "service" },
    });
    const offer = await f.services.offers.create({
      data: {
        productId: product.id,
        storeId: f.props.storeId,
        sku: `${method}-${randomUUID()}`,
      },
    });
    selectedServices.push({ offerId: offer.id, quantity: 1 });
  }
  const originalQuote = f.services.offers.quote.getMockImplementation();
  f.services.offers.quote.mockImplementation(async (input: any) => ({
    ...(await originalQuote(input)),
    amount: null,
    issues: [
      {
        code: "unavailable",
        offerId: input.services[1].offerId,
        message: "Choose one delivery method",
      },
    ],
  }));
  await expect(
    f.create.execute({
      ...f.props,
      services: selectedServices,
    }),
  ).rejects.toThrow("Choose one delivery method");
  expect(await f.owners()).toHaveLength(0);
  expect(
    await f.services.lines.findSelection({
      params: {
        filters: {
          and: [
            { column: "productId", method: "eq", value: f.props.productId },
          ],
        },
      },
    }),
  ).toHaveLength(0);
});

it("rolls back the complete graph on a relation failure and permits a clean retry", async () => {
  const f = await fixture();
  const purchase = purchaseIdentity(f.props.subjectId, f.props.productId, {
    provider: "dummy",
    requestId: randomUUID(),
  })!;
  const props = { ...f.props, purchase };
  const actionId = purchaseActionId(purchase.key);
  cleanup.push(() => db.delete(Action).where(eq(Action.id, actionId)));
  const failedWrite = jest
    .spyOn(f.services.actionOwners, "create")
    .mockRejectedValueOnce(new Error("fixture relation failure"));
  await expect(f.create.execute(props)).rejects.toThrow(
    "fixture relation failure",
  );
  expect(await f.owners()).toHaveLength(0);
  expect(
    await f.services.action.findOperation({
      id: actionId,
      type: purchaseOperationType,
    }),
  ).toBeUndefined();
  const lines = await f.services.lines.findSelection({
    params: {
      filters: {
        and: [{ column: "productId", method: "eq", value: f.props.productId }],
      },
    },
  });
  expect(lines).toHaveLength(0);
  failedWrite.mockRestore();
  await f.create.execute(props);
  expect(await f.owners()).toHaveLength(1);
});

it("allows a repeat purchase after history transition and an independent Subject cart", async () => {
  const f = await fixture();
  await f.create.execute(f.props);
  const [link] = await f.owners();
  await f.services.order.update({
    id: link.ecommerceModuleOrderId,
    data: { type: "history" },
  });
  await f.create.execute(f.props);
  expect(await f.owners()).toHaveLength(2);
  const other = await f.subjects.insert({
    slug: `pr264-other-${randomUUID()}`,
  });
  if (!other.id) throw new Error("Fixture Subject has no ID");
  cleanup.push(() => purgeFixture(f.subjects, other.id));
  await f.otherInstance.execute({ ...f.props, subjectId: other.id });
});
