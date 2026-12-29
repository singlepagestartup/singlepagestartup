/**
 * BDD Suite: seller catalogues and buyer checkout across stores.
 * Given sellers, a buyer, and distinct physical and digital offers with prices and inventory.
 * When the buyer compares SKUs from one store, selects a contractor, or retries a partially settled payment,
 * and sellers or administrators update offers and stock,
 * Then quotes and saved amounts agree, existing invoices survive retries, and access and holds are enforced.
 */
import { randomUUID } from "node:crypto";
import { sign } from "hono/jwt";
import qs from "qs";
import {
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER } from "@sps/shared-utils";
import { createService } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { api as fileStorageModuleFileApi } from "@sps/file-storage/models/file/sdk/server";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import { api as rbacModuleIdentityApi } from "@sps/rbac/models/identity/sdk/server";
import { api as rbacModuleSubjectsToIdentitiesApi } from "@sps/rbac/relations/subjects-to-identities/sdk/server";
import { api as rbacModulePermissionApi } from "@sps/rbac/models/permission/sdk/server";
import { api as rbacModuleRoleApi } from "@sps/rbac/models/role/sdk/server";
import { api as rbacModuleSubjectsToEcommerceModuleProductsApi } from "@sps/rbac/relations/subjects-to-ecommerce-module-products/sdk/server";
import { api as rbacModuleSubjectsToRolesApi } from "@sps/rbac/relations/subjects-to-roles/sdk/server";
import { api as ecommerceModuleStoreApi } from "@sps/ecommerce/models/store/sdk/server";
import { api as ecommerceModuleProductApi } from "@sps/ecommerce/models/product/sdk/server";
import { api as ecommerceModuleStoresToProductsApi } from "@sps/ecommerce/relations/stores-to-products/sdk/server";
import { api as ecommerceModuleStoresToProductsToStoresToProductsApi } from "@sps/ecommerce/relations/stores-to-products-to-stores-to-products/sdk/server";
import { api as ecommerceModuleAttributeApi } from "@sps/ecommerce/models/attribute/sdk/server";
import { api as ecommerceModuleAttributeKeyApi } from "@sps/ecommerce/models/attribute-key/sdk/server";
import { api as ecommerceModuleAttributeKeysToAttributesApi } from "@sps/ecommerce/relations/attribute-keys-to-attributes/sdk/server";
import { api as ecommerceModuleProductsToAttributesApi } from "@sps/ecommerce/relations/products-to-attributes/sdk/server";
import { api as ecommerceModuleStoresToProductsToAttributesApi } from "@sps/ecommerce/relations/stores-to-products-to-attributes/sdk/server";
import { api as billingModuleCurrencyApi } from "@sps/billing/models/currency/sdk/server";
import { api as ecommerceModuleOrderApi } from "@sps/ecommerce/models/order/sdk/server";
import { api as ecommerceModuleOrdersToProductsApi } from "@sps/ecommerce/relations/orders-to-products/sdk/server";
import { api as ecommerceModuleOrdersToBillingModulePaymentIntentsApi } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/sdk/server";
import { api as ecommerceModuleOrdersToProductsToStoresToProductsApi } from "@sps/ecommerce/relations/orders-to-products-to-stores-to-products/sdk/server";
import { api as ecommerceModuleOrdersToProductsToOrdersToProductsApi } from "@sps/ecommerce/relations/orders-to-products-to-orders-to-products/sdk/server";
import { api as ecommerceModuleOrdersToBillingModulePaymentIntentsToStoresToProductsApi } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-stores-to-products/sdk/server";
import { api as ecommerceModuleOrdersToBillingModulePaymentIntentsToOrdersToProductsApi } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-orders-to-products/sdk/server";
import { api as billingModulePaymentIntentsToCurrenciesApi } from "@sps/billing/relations/payment-intents-to-currencies/sdk/server";
import { api as billingModulePaymentIntentApi } from "@sps/billing/models/payment-intent/sdk/server";
import { api as billingModuleInvoiceApi } from "@sps/billing/models/invoice/sdk/server";
import { api as billingModulePaymentIntentsToInvoicesApi } from "@sps/billing/relations/payment-intents-to-invoices/sdk/server";
import type {
  ICatalogCreateOfferInput,
  ICatalogCreateOfferResult,
} from "@sps/rbac/models/subject/sdk/model";
import { getApiUrl, getRequiredEnv } from "../../issue-154/test-utils/env";
import { createScenarioAssembly } from "../../../test-utils/assembly";
import { cleanScenarioRecords } from "../../../test-utils/cleanup";
import { cleanupBuyerOrders } from "../../../test-utils/checkout";
import { route as currencyRoute } from "@sps/billing/models/currency/sdk/model";
import { route as offerAttributesRoute } from "@sps/ecommerce/relations/stores-to-products-to-attributes/sdk/model";
import { route as serviceOptionsRoute } from "@sps/ecommerce/relations/stores-to-products-to-stores-to-products/sdk/model";

interface IActor {
  id: string;
  email: string;
  options: { headers: Record<string, string> };
}
const cleanup: (() => Promise<unknown>)[] = [];
const attributes = new Set<string>();
const newKeys = new Set<string>();
let originalKeys = new Set<string>();
const suffix = randomUUID();
const operator = () => ({
  headers: {
    "X-RBAC-SECRET-KEY": getRequiredEnv("RBAC_SECRET_KEY"),
    "Cache-Control": "no-store",
  },
});

async function create(
  api: {
    create: (
      props: Parameters<typeof ecommerceModuleStoreApi.create>[0],
    ) => Promise<{ id: string }>;
    delete: (
      props: Parameters<typeof ecommerceModuleStoreApi.delete>[0],
    ) => Promise<unknown>;
  },
  data: Parameters<typeof ecommerceModuleStoreApi.create>[0]["data"],
  options: { headers: Record<string, string> } = operator(),
) {
  const record = await api.create({ data, options });
  cleanup.unshift(async () => {
    try {
      await api.delete({ id: record.id, options: operator() });
    } catch (error) {
      const failure = error as { status?: unknown; message?: unknown };
      if (
        failure.status !== 404 &&
        !String(failure.message).includes("not found") &&
        !String(failure.message).includes("Not Found")
      ) {
        throw error;
      }
    }
  });
  if (api === ecommerceModuleStoresToProductsToStoresToProductsApi) {
    await grantFixtureRead(`${serviceOptionsRoute}/${record.id}`);
  }
  return record;
}

async function createStore(
  actor: IActor,
  data: Parameters<
    typeof rbacModuleSubjectApi.ecommerceModuleStoreCreate
  >[0]["data"],
) {
  const store = await rbacModuleSubjectApi.ecommerceModuleStoreCreate({
    id: actor.id,
    options: actor.options,
    data,
  });
  cleanup.unshift(() =>
    ecommerceModuleStoreApi.delete({ id: store.id, options: operator() }),
  );
  return store;
}
async function linkService(
  actor: IActor,
  storeId: string,
  offerId: string,
  targetStoresToProductsId: string,
  variant: "delivery" | "add-on",
) {
  const link =
    await rbacModuleSubjectApi.ecommerceModuleStoreFindByIdOfferFindByIdLinkCreate(
      {
        id: actor.id,
        options: actor.options,
        ecommerceModuleStoreId: storeId,
        ecommerceModuleOfferId: offerId,
        data: { targetStoresToProductsId, variant },
      },
    );
  cleanup.unshift(() =>
    ecommerceModuleStoresToProductsToStoresToProductsApi.delete({
      id: link.id,
      options: operator(),
    }),
  );
}
async function grantFixtureRead(path: string) {
  const permissions = await rbacModulePermissionApi.find({
    params: {
      filters: {
        and: [
          { column: "path", method: "eq", value: path },
          { column: "method", method: "eq", value: "GET" },
          { column: "type", method: "eq", value: "HTTP" },
        ],
      },
    },
    options: operator(),
  });
  if (!permissions) throw new Error("Could not read the fixture permission");
  if (!permissions.length) {
    await create(rbacModulePermissionApi, {
      path,
      method: "GET",
      type: "HTTP",
    });
  }
}

async function actor(name: string): Promise<IActor> {
  const person = await create(rbacModuleSubjectApi, {
    slug: `issue414-${name}-${suffix}`,
  });
  const identity = await create(rbacModuleIdentityApi, {
    email: `${name}-${suffix}@example.test`,
  });
  await create(rbacModuleSubjectsToIdentitiesApi, {
    subjectId: person.id,
    identityId: identity.id,
  });
  const now = Math.floor(Date.now() / 1000);
  const token = await sign(
    { subject: { id: person.id }, iat: now, exp: now + 300 },
    getRequiredEnv("RBAC_JWT_SECRET"),
    "HS256",
  );
  return {
    id: person.id,
    email: `${name}-${suffix}@example.test`,
    options: {
      headers: {
        Authorization: `Bearer ${token}`,
        "Cache-Control": "no-store",
      },
    },
  };
}

async function captureAttributes(
  api:
    | typeof ecommerceModuleProductsToAttributesApi
    | typeof ecommerceModuleStoresToProductsToAttributesApi,
  column: "productId" | "storesToProductsId",
  id: string,
) {
  const rows = await api.find({
    params: { filters: { and: [{ column, method: "eq", value: id }] } },
    options: operator(),
  });
  if (!rows) {
    throw new Error("Could not read captured product or offer attributes");
  }
  for (const row of rows) {
    attributes.add(row.attributeId);
    if (api === ecommerceModuleStoresToProductsToAttributesApi) {
      await grantFixtureRead(`${offerAttributesRoute}/${row.id}`);
    }
    const links = await ecommerceModuleAttributeKeysToAttributesApi.find({
      params: {
        filters: {
          and: [
            { column: "attributeId", method: "eq", value: row.attributeId },
          ],
        },
      },
      options: operator(),
    });
    for (const link of links ?? []) {
      if (!originalKeys.has(link.attributeKeyId)) {
        newKeys.add(link.attributeKeyId);
      }
    }
  }
}

async function offer(
  actor: IActor,
  data: ICatalogCreateOfferInput,
): Promise<ICatalogCreateOfferResult> {
  const { storeId, product, productId, ...body } = data;
  if (!storeId) throw new Error("Offer fixture requires a store");
  const scope = {
    id: actor.id,
    ecommerceModuleStoreId: storeId,
    options: actor.options,
  };
  const result = product
    ? await rbacModuleSubjectApi.ecommerceModuleStoreFindByIdProductCreate({
        ...scope,
        data: { ...body, product },
      })
    : await rbacModuleSubjectApi.ecommerceModuleStoreFindByIdProductFindByIdOfferCreate(
        { ...scope, ecommerceModuleProductId: productId!, data: body },
      );
  if (data.product) {
    cleanup.unshift(() =>
      ecommerceModuleProductApi.delete({
        id: result.product.id,
        options: operator(),
      }),
    );
    await captureAttributes(
      ecommerceModuleProductsToAttributesApi,
      "productId",
      result.product.id,
    );
  }
  cleanup.unshift(() =>
    ecommerceModuleStoresToProductsApi.delete({
      id: result.offer.id,
      options: operator(),
    }),
  );
  await captureAttributes(
    ecommerceModuleStoresToProductsToAttributesApi,
    "storesToProductsId",
    result.offer.id,
  );
  return result;
}

beforeAll(async () => {
  for (const [method, operation] of [
    ["GET", "catalogue-context"],
    ["POST", "offers"],
    ["POST", "catalogue-attributes"],
    ["POST", "stores"],
    [
      "PATCH",
      "stores/[ecommerce.stores.id]/attributes/[ecommerce.attributes.id]",
    ],
    [
      "PATCH",
      "stores/[ecommerce.stores.id]/offers/[ecommerce.stores-to-products.id]",
    ],
    [
      "POST",
      "stores/[ecommerce.stores.id]/offers/[ecommerce.stores-to-products.id]/links",
    ],
  ]) {
    const path = `/api/rbac/subjects/[rbac.subjects.id]/ecommerce-module/${operation}`;
    const installed = await rbacModulePermissionApi.find({
      params: {
        filters: {
          and: [
            { column: "method", method: "eq", value: method },
            { column: "path", method: "eq", value: path },
          ],
        },
      },
      options: operator(),
    });
    if (!installed?.length) {
      await create(rbacModulePermissionApi, { type: "HTTP", method, path });
    }
  }
  const keys = await ecommerceModuleAttributeKeyApi.find({
    options: operator(),
  });
  if (!keys) {
    throw new Error("Fixture attribute keys did not return a collection");
  }
  originalKeys = new Set(keys.map((key) => key.id));
});

afterAll(async () => {
  const attributeCleanup = [...attributes].map(
    (id) => () =>
      ecommerceModuleAttributeApi.delete({ id, options: operator() }),
  );
  const keyCleanup = [...newKeys].map((id) => async () => {
    const references = await ecommerceModuleAttributeKeysToAttributesApi.find({
      params: {
        filters: {
          and: [{ column: "attributeKeyId", method: "eq", value: id }],
        },
      },
      options: operator(),
    });
    if (!references) {
      throw new Error("Fixture key references did not return a collection");
    }
    if (!references.length) {
      await ecommerceModuleAttributeKeyApi.delete({ id, options: operator() });
    }
  });
  try {
    await cleanScenarioRecords([
      ...cleanup.splice(0),
      ...attributeCleanup,
      ...keyCleanup,
    ]);
  } finally {
    await getPostgresClient().end();
    resetPostgresClient();
    const kv = new KvProvider({ type: KV_PROVIDER }).client;
    if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
  }
});

it("reuses mixed-currency checkout invoices and resumes only USD after local RUB settlement", async () => {
  expect(
    getRequiredEnv("ALLOWED_BILLING_SERVICE_PROVIDERS").split(","),
  ).toContain("dummy");
  const seller = await actor("money-seller");
  const buyer = await actor("money-buyer");
  const store = await createStore(seller, {
    slug: `issue414-money-store-${suffix}`,
    title: { en: "Money test store" },
  });
  const rub = await create(billingModuleCurrencyApi, {
    slug: `issue414-money-rub-${suffix}`,
    title: "RUB",
    symbol: "₽",
    minorUnitDigits: 2,
  });
  const usd = await create(billingModuleCurrencyApi, {
    slug: `issue414-money-usd-${suffix}`,
    title: "USD",
    symbol: "$",
    minorUnitDigits: 2,
  });
  const main = await offer(seller, {
    storeId: store.id,
    product: {
      title: { en: "Money test wardrobe" },
      kind: "physical",
      formula: "unit_price * quantity",
    },
    prices: [{ currencyId: rub.id, amount: "5000" }],
    stockQuantity: 3,
  });
  const delivery = await offer(seller, {
    storeId: store.id,
    product: {
      title: { en: "Money test delivery" },
      kind: "service",
      formula: "unit_price",
    },
    prices: [{ currencyId: rub.id, amount: "1000" }],
    settings: { receiptMethod: "shipping" },
  });
  const assembly = await offer(seller, {
    storeId: store.id,
    product: {
      title: { en: "Money test assembly" },
      kind: "service",
      formula: "unit_price * serviced_qty",
    },
    prices: [{ currencyId: rub.id, amount: "2000" }],
  });
  const chair = await offer(seller, {
    storeId: store.id,
    product: {
      title: { en: "Money test chair" },
      kind: "physical",
      formula: "unit_price * quantity",
    },
    prices: [{ currencyId: rub.id, amount: "3000" }],
  });
  const digital = await offer(seller, {
    storeId: store.id,
    product: {
      title: { en: "Money test digital download" },
      kind: "digital",
      formula: "unit_price * quantity",
    },
    prices: [{ currencyId: usd.id, amount: "20" }],
  });
  await linkService(
    seller,
    store.id,
    main.offer.id,
    delivery.offer.id,
    "delivery",
  );
  await linkService(
    seller,
    store.id,
    main.offer.id,
    assembly.offer.id,
    "add-on",
  );
  const path = `/api/rbac/subjects/${buyer.id}/ecommerce-module/orders`;
  for (const [method, target] of [
    ["POST", path],
    ["GET", path],
    ["POST", `${path}/checkout`],
  ]) {
    await create(rbacModulePermissionApi, {
      type: "HTTP",
      method,
      path: target,
    });
  }
  cleanup.unshift(() =>
    cleanupBuyerOrders(buyer.id, (id) =>
      fileStorageModuleFileApi.delete({ id, options: operator() }),
    ),
  );
  const orderIds: string[] = [];
  for (const [product, currencyId, services] of [
    [
      main,
      rub.id,
      [
        { offerId: delivery.offer.id, quantity: 1 },
        { offerId: assembly.offer.id, quantity: 1 },
      ],
    ],
    [chair, rub.id, []],
    [digital, usd.id, []],
  ] as const) {
    await rbacModuleSubjectApi.ecommerceModuleOrderCreate({
      id: buyer.id,
      options: buyer.options,
      data: {
        productId: product.product.id,
        offerId: product.offer.id,
        quantity: 1,
        billingModuleCurrencyId: currencyId,
        destination: { address: "Saint Petersburg, money test" },
        services: [...services],
      },
    });
  }
  const orders = await rbacModuleSubjectApi.ecommerceModuleOrderList({
    id: buyer.id,
    options: buyer.options,
  });
  expect(orders).toHaveLength(3);
  for (const order of orders) {
    orderIds.push(order.id);
  }
  const checkoutInput = {
    email: buyer.email,
    provider: "dummy" as const,
    ecommerceModule: { orders: orderIds.map((id) => ({ id })) },
  };
  async function readAttempts() {
    const rows =
      await ecommerceModuleOrdersToBillingModulePaymentIntentsApi.find({
        params: {
          filters: {
            and: [{ column: "orderId", method: "inArray", value: orderIds }],
          },
        },
        options: operator(),
      });
    if (!rows) {
      throw new Error("Fixture attempts did not return a collection");
    }
    if (!rows.length) {
      return [];
    }
    const [offers, currencies, lines] = await Promise.all([
      ecommerceModuleOrdersToBillingModulePaymentIntentsToStoresToProductsApi.find(
        {
          params: {
            filters: {
              and: [
                {
                  column: "orderPaymentAllocationId",
                  method: "inArray",
                  value: rows.map(({ id }) => id),
                },
                { column: "variant", method: "eq", value: "accepted" },
              ],
            },
          },
          options: operator(),
        },
      ),
      billingModulePaymentIntentsToCurrenciesApi.find({
        params: {
          filters: {
            and: [
              {
                column: "paymentIntentId",
                method: "inArray",
                value: rows.map(
                  ({ billingModulePaymentIntentId }) =>
                    billingModulePaymentIntentId,
                ),
              },
            ],
          },
        },
        options: operator(),
      }),
      ecommerceModuleOrdersToBillingModulePaymentIntentsToOrdersToProductsApi.find(
        {
          params: {
            filters: {
              and: [
                {
                  column: "orderPaymentAllocationId",
                  method: "inArray",
                  value: rows.map(({ id }) => id),
                },
                { column: "variant", method: "eq", value: "accepted" },
              ],
            },
          },
          options: operator(),
        },
      ),
    ]);
    if (!offers || !currencies || !lines) {
      throw new Error("Could not read the accepted payment associations");
    }
    return rows.map((row) => {
      const acceptedOffers = offers.filter(
        (link) => link.orderPaymentAllocationId === row.id,
      );
      const acceptedLines = lines.filter(
        (link) => link.orderPaymentAllocationId === row.id,
      );
      const paymentCurrencies = currencies.filter(
        (link) => link.paymentIntentId === row.billingModulePaymentIntentId,
      );
      expect(acceptedOffers).toHaveLength(1);
      expect(acceptedLines).toHaveLength(1);
      expect(paymentCurrencies).toHaveLength(1);
      return {
        ...row,
        offerId: acceptedOffers[0].offerId,
        orderLineId: acceptedLines[0].orderLineId,
        currencyId: paymentCurrencies[0].currencyId,
      };
    });
  }
  // Dummy settles immediately when its real provider is invoked. Prepare the
  // exact orders, holds and invoices through the checkout owner, then model a
  // provider that has issued payment links but has not confirmed them yet.
  const subject = createService(createScenarioAssembly());
  await subject.ecommerceOrderCheckout(
    { id: buyer.id, ...checkoutInput },
    { deferProviderCheckout: true },
  );
  const attempts = await readAttempts();
  expect(attempts).toHaveLength(5);
  const intentIds = [
    ...new Set(attempts.map((attempt) => attempt.billingModulePaymentIntentId)),
  ];
  expect(intentIds).toHaveLength(2);
  const preparedInvoices = await billingModulePaymentIntentsToInvoicesApi.find({
    params: {
      filters: {
        and: [
          { column: "paymentIntentId", method: "inArray", value: intentIds },
        ],
      },
    },
    options: operator(),
  });
  expect(preparedInvoices).toHaveLength(2);
  const payments = subject.modules.billing.paymentIntent;
  for (const { paymentIntentId, invoiceId } of preparedInvoices!) {
    expect(
      await billingModuleInvoiceApi.findById({
        id: invoiceId,
        options: operator(),
      }),
    ).toMatchObject({ status: "draft", provider: "dummy" });
    if (
      !(await payments.claimCheckoutDispatch({
        id: paymentIntentId,
        provider: "dummy",
      }))
    ) {
      throw new Error("Could not prepare the fixture provider response");
    }
    await billingModuleInvoiceApi.update({
      id: invoiceId,
      data: {
        status: "open",
        providerId: randomUUID(),
        paymentUrl: `https://fixture.test/pay/${invoiceId}`,
      },
      options: operator(),
    });
    if (!(await payments.markCheckoutExposed({ id: paymentIntentId }))) {
      throw new Error("Could not expose the fixture payment link");
    }
  }
  const checkout = await rbacModuleSubjectApi.ecommerceModuleOrderCheckout({
    id: buyer.id,
    options: buyer.options,
    data: checkoutInput,
  });
  const invoices = checkout.billingModule.invoices;
  expect(invoices.map(({ id }) => id).sort()).toEqual(
    preparedInvoices!.map(({ invoiceId }) => invoiceId).sort(),
  );
  expect(
    invoices.map((invoice) => Number(invoice.amount)).sort((a, b) => a - b),
  ).toEqual([20, 11000]);
  expect(invoices.every((invoice) => invoice.status === "open")).toBe(true);
  const reservationState = (rows: typeof attempts) =>
    rows
      .map((row) => ({
        id: row.id,
        orderId: row.orderId,
        paymentIntentId: row.billingModulePaymentIntentId,
        offerId: row.offerId,
        orderLineId: row.orderLineId,
        currencyId: row.currencyId,
        quantity: row.reservationQuantity,
        status: row.reservationStatus,
        snapshot: row.purchaseSnapshot,
      }))
      .sort((left, right) => left.id.localeCompare(right.id));
  const invoiceLinks = (rows: typeof invoices) =>
    rows
      .map((invoice) => ({ id: invoice.id, paymentUrl: invoice.paymentUrl }))
      .sort((left, right) => left.id.localeCompare(right.id));
  // Collection grants can expose record IDs and counts. A search on a
  // detail field must filter out records the caller cannot open.
  const collectionChecks = [
    { path: "/api/billing/payment-intents", ids: intentIds },
    { path: "/api/billing/payment-intents/count", ids: intentIds, count: true },
    {
      path: "/api/billing/payment-intents-to-invoices",
      ids: preparedInvoices!.map(({ id }) => id),
    },
    { path: "/api/ecommerce/orders", ids: orderIds },
    {
      path: "/api/ecommerce/orders-to-products",
      ids: attempts.map(({ orderLineId }) => orderLineId),
    },
    {
      path: "/api/ecommerce/orders-to-billing-module-payment-intents/count",
      ids: attempts.map(({ id }) => id),
      count: true,
    },
  ];
  const detailPaths = [
    `/api/billing/payment-intents/${intentIds[0]}`,
    `/api/billing/invoices/${invoices[0].id}`,
    `/api/billing/payment-intents-to-invoices/${preparedInvoices![0].id}`,
    `/api/ecommerce/orders/${orderIds[0]}`,
    `/api/ecommerce/orders-to-products/${attempts[0].orderLineId}`,
    `/api/ecommerce/orders-to-billing-module-payment-intents/${attempts[0].id}`,
    `/api/ecommerce/orders/${orderIds[0]}/extended`,
  ];
  for (const headers of [
    undefined,
    buyer.options.headers,
    seller.options.headers,
  ]) {
    for (const { path, ids, count } of collectionChecks) {
      const idFilter = { column: "id", method: "inArray", value: ids };
      const metadataQuery = qs.stringify({ filters: { and: [idFilter] } });
      const metadata = await fetch(`${getApiUrl()}${path}?${metadataQuery}`, {
        headers,
      });
      if (metadata.status === 200) {
        const body = await metadata.json();
        if (count) {
          expect({ path, data: body.data }).toEqual({
            path,
            data: new Set(ids).size,
          });
        } else {
          expect({ path, metadataOnly: body.metadataOnly }).toEqual({
            path,
            metadataOnly: true,
          });
          expect(body.data.map((row: { id: string }) => row.id).sort()).toEqual(
            [...new Set(ids)].sort(),
          );
          for (const row of body.data) {
            expect(
              Object.keys(row).filter(
                (key) =>
                  ![
                    "id",
                    "createdAt",
                    "updatedAt",
                    "slug",
                    "orderIndex",
                  ].includes(key),
              ),
            ).toEqual([]);
          }
        }
      } else {
        expect({ path, denied: [401, 403].includes(metadata.status) }).toEqual({
          path,
          denied: true,
        });
      }
      const detailQuery = qs.stringify({
        filters: {
          and: [idFilter, { column: "variant", method: "ne", value: "hidden" }],
        },
      });
      const filtered = await fetch(`${getApiUrl()}${path}?${detailQuery}`, {
        headers,
      });
      if (filtered.status === 200) {
        expect({ path, data: (await filtered.json()).data }).toEqual({
          path,
          data: count ? 0 : [],
        });
      } else {
        expect({ path, denied: [401, 403].includes(filtered.status) }).toEqual({
          path,
          denied: true,
        });
      }
    }
    for (const path of detailPaths) {
      const response = await fetch(`${getApiUrl()}${path}`, { headers });
      expect({ path, denied: [401, 403].includes(response.status) }).toEqual({
        path,
        denied: true,
      });
    }
  }
  const otherSubject = await fetch(
    `${getApiUrl()}/api/rbac/subjects/${buyer.id}/ecommerce-module/orders?includePurchaseDetails=true`,
    { headers: seller.options.headers },
  );
  expect([400, 401, 403]).toContain(otherSubject.status);
  const operatorIntent = await billingModulePaymentIntentApi.findById({
    id: intentIds[0],
    options: operator(),
  });
  expect(operatorIntent?.id).toBe(intentIds[0]);
  const repeatedCheckout =
    await rbacModuleSubjectApi.ecommerceModuleOrderCheckout({
      id: buyer.id,
      options: buyer.options,
      data: checkoutInput,
    });
  expect(invoiceLinks(repeatedCheckout.billingModule.invoices)).toEqual(
    invoiceLinks(invoices),
  );
  expect(reservationState(await readAttempts())).toEqual(
    reservationState(attempts),
  );
  const snapshots = attempts.map((attempt) => attempt.purchaseSnapshot!);
  expect(snapshots.every((snapshot) => snapshot?.version === 1)).toBe(true);
  const acceptedCharges = attempts.map(
    ({ offerId, currencyId, purchaseSnapshot }) => ({
      offerId,
      currencyId,
      amount: purchaseSnapshot?.charge.amount,
      role: purchaseSnapshot?.charge.role,
    }),
  );
  expect(acceptedCharges).toHaveLength(5);
  expect(acceptedCharges).toEqual(
    expect.arrayContaining([
      {
        offerId: main.offer.id,
        currencyId: rub.id,
        amount: "5000.00",
        role: "product",
      },
      {
        offerId: delivery.offer.id,
        currencyId: rub.id,
        amount: "1000.00",
        role: "delivery",
      },
      {
        offerId: assembly.offer.id,
        currencyId: rub.id,
        amount: "2000.00",
        role: "add-on",
      },
      {
        offerId: chair.offer.id,
        currencyId: rub.id,
        amount: "3000.00",
        role: "product",
      },
      {
        offerId: digital.offer.id,
        currencyId: usd.id,
        amount: "20.00",
        role: "product",
      },
    ]),
  );
  const byOrder = new Map<string, typeof snapshots>();
  for (const [index, attempt] of attempts.entries()) {
    byOrder.set(attempt.orderId, [
      ...(byOrder.get(attempt.orderId) ?? []),
      snapshots[index],
    ]);
  }
  expect(
    [...byOrder.values()]
      .map((rows) =>
        rows.reduce((sum, row) => sum + Number(row.charge.amount), 0),
      )
      .sort((a, b) => a - b),
  ).toEqual([20, 3000, 8000]);
  const rubInvoice = invoices.find(
    (invoice) => Number(invoice.amount) === 11000,
  )!;
  const usdInvoice = invoices.find((invoice) => Number(invoice.amount) === 20)!;
  expect(typeof usdInvoice.paymentUrl).toBe("string");
  expect(usdInvoice.paymentUrl).not.toBe("");
  const usdAttempts = attempts.filter(
    (attempt) => attempt.currencyId === usd.id,
  );
  expect(usdAttempts).toHaveLength(1);
  const usdOrderIds = [
    ...new Set(usdAttempts.map((attempt) => attempt.orderId)),
  ];
  expect(usdOrderIds).toHaveLength(1);
  const usdInvoiceLinks = await billingModulePaymentIntentsToInvoicesApi.find({
    params: {
      filters: {
        and: [{ column: "invoiceId", method: "eq", value: usdInvoice.id }],
      },
    },
    options: operator(),
  });
  expect(usdInvoiceLinks).toHaveLength(1);
  const usdIntentId = usdInvoiceLinks![0].paymentIntentId;
  expect(
    usdAttempts.every(
      (attempt) => attempt.billingModulePaymentIntentId === usdIntentId,
    ),
  ).toBe(true);
  expect([
    ...new Set(
      attempts
        .filter(
          (attempt) => attempt.billingModulePaymentIntentId === usdIntentId,
        )
        .map((attempt) => attempt.orderId),
    ),
  ]).toEqual(usdOrderIds);
  await rbacModuleSubjectApi.ecommerceModuleStoreFindByIdOfferFindByIdUpdate({
    id: seller.id,
    ecommerceModuleStoreId: store.id,
    ecommerceModuleOfferId: main.offer.id,
    data: { variant: "hidden" },
    options: seller.options,
  });
  await expect(
    ecommerceModuleStoresToProductsApi.quote({
      data: { offerId: main.offer.id, quantity: 1, currencyId: rub.id },
    }),
  ).rejects.toThrow();
  expect(
    (
      await billingModuleInvoiceApi.findById({
        id: rubInvoice.id,
        options: operator(),
      })
    )?.status,
  ).toBe("open");
  const settled = await fetch(
    `${getApiUrl()}/api/rbac/subjects/ecommerce-module/orders/payment-intents/dummy/webhook`,
    {
      method: "POST",
      headers: { ...operator().headers, "Content-Type": "application/json" },
      body: JSON.stringify({ data: { id: rubInvoice.id } }),
    },
  );
  expect(settled.status).toBe(200);
  expect(
    (
      await billingModuleInvoiceApi.findById({
        id: rubInvoice.id,
        options: operator(),
      })
    )?.status,
  ).toBe("paid");
  expect(
    (
      await billingModuleInvoiceApi.findById({
        id: usdInvoice.id,
        options: operator(),
      })
    )?.status,
  ).toBe("open");
  const afterPartialSettlement = await readAttempts();
  const resumedUsd = await rbacModuleSubjectApi.ecommerceModuleOrderCheckout({
    id: buyer.id,
    options: buyer.options,
    data: {
      ...checkoutInput,
      ecommerceModule: { orders: usdOrderIds.map((id) => ({ id })) },
    },
  });
  expect(invoiceLinks(resumedUsd.billingModule.invoices)).toEqual(
    invoiceLinks([usdInvoice]),
  );
  expect(
    resumedUsd.billingModule.invoices.map((invoice) => Number(invoice.amount)),
  ).toEqual([20]);
  expect(reservationState(await readAttempts())).toEqual(
    reservationState(afterPartialSettlement),
  );
  expect(
    (
      await billingModuleInvoiceApi.findById({
        id: rubInvoice.id,
        options: operator(),
      })
    )?.status,
  ).toBe("paid");
  const purchases = await rbacModuleSubjectApi.ecommerceModuleOrderList({
    id: buyer.id,
    options: buyer.options,
    params: {
      includePurchaseDetails: true,
      filters: { and: [{ column: "id", method: "inArray", value: orderIds }] },
    },
  });
  const details = purchases.map((purchase) => purchase.purchaseDetails!);
  expect(
    details
      .map((detail) =>
        detail.totals.reduce((sum, total) => sum + Number(total.total), 0),
      )
      .sort((a, b) => a - b),
  ).toEqual([20, 3000, 8000]);
  const rubShares = details
    .flatMap((detail) => detail.invoiceShares ?? [])
    .filter((share) => share.invoiceId === rubInvoice.id);
  expect(
    rubShares
      .map((share) => share.amount)
      .sort((a, b) => Number(a) - Number(b)),
  ).toEqual([3000, 8000]);
  expect(
    rubShares.every(
      (share) =>
        share.invoiceAmount === 11000 &&
        share.status === "paid" &&
        share.orderIds.length === 2,
    ),
  ).toBe(true);
  expect(
    details
      .flatMap((detail) => detail.invoiceShares ?? [])
      .find((share) => share.invoiceId === usdInvoice.id)?.status,
  ).toBe("open");
});

it("quotes the same contractor services for guests and buyers across two SKUs of one store", async () => {
  const a = await actor("seller-a");
  const b = await actor("seller-b");
  const buyer = await actor("buyer");
  const storeA = await createStore(a, {
    slug: `issue414-store-a-${suffix}`,
    title: { en: "Store A" },
  });
  const storeB = await createStore(b, {
    slug: `issue414-store-b-${suffix}`,
    title: { en: "Store B" },
  });
  const rub = await create(billingModuleCurrencyApi, {
    slug: `issue414-rub-${suffix}`,
    title: "RUB",
    symbol: "₽",
    minorUnitDigits: 2,
  });
  const usd = await create(billingModuleCurrencyApi, {
    slug: `issue414-usd-${suffix}`,
    title: "USD",
    symbol: "$",
    minorUnitDigits: 2,
  });
  await grantFixtureRead(`${currencyRoute}/${rub.id}`);
  await grantFixtureRead(`${currencyRoute}/${usd.id}`);
  const mainA = await offer(a, {
    storeId: storeA.id,
    product: {
      title: { en: "Wardrobe" },
      kind: "physical",
      formula: "unit_price * quantity",
    },
    configurationKey: "oak-two-doors",
    prices: [
      { currencyId: rub.id, amount: "5000" },
      { currencyId: usd.id, amount: "60" },
    ],
    stockQuantity: "3",
  });
  const deliveryA = await offer(a, {
    storeId: storeA.id,
    product: {
      title: { en: "Delivery" },
      kind: "service",
      formula: "unit_price",
    },
    prices: [{ currencyId: rub.id, amount: "1000" }],
    settings: { receiptMethod: "shipping" },
  });
  const assemblyA = await offer(a, {
    storeId: storeA.id,
    product: {
      title: { en: "Assembly" },
      kind: "service",
      formula: "unit_price * serviced_qty",
    },
    prices: [{ currencyId: rub.id, amount: "2000" }],
  });
  const mainB = await offer(a, {
    storeId: storeA.id,
    productId: mainA.product.id,
    configurationKey: "oak-two-doors",
    formula: "unit_price * quantity",
    prices: [{ currencyId: rub.id, amount: "5400" }],
    stockQuantity: 2,
  });
  const deliveryB = await offer(b, {
    storeId: storeB.id,
    product: { title: { en: "Contractor pickup" }, kind: "service" },
    formula: "unit_price",
    prices: [{ currencyId: rub.id, amount: "500" }],
    settings: { receiptMethod: "pickup" },
  });
  const assemblyB = await offer(b, {
    storeId: storeB.id,
    product: { title: { en: "Contractor assembly" }, kind: "service" },
    formula: "unit_price * serviced_qty",
    prices: [{ currencyId: rub.id, amount: "1500" }],
  });
  for (const [delivery, assembly] of [
    [deliveryA, assemblyA],
    [deliveryB, assemblyB],
  ] as const) {
    await linkService(
      a,
      storeA.id,
      mainA.offer.id,
      delivery.offer.id,
      "delivery",
    );
    await linkService(
      a,
      storeA.id,
      mainA.offer.id,
      assembly.offer.id,
      "add-on",
    );
  }
  const destination = {
    address: "Saint Petersburg, test destination",
    region: "spb",
  };
  const selectionA = {
    offerId: mainA.offer.id,
    quantity: 1,
    currencyId: rub.id,
    destination,
    services: [
      { offerId: deliveryA.offer.id, quantity: 1 },
      { offerId: assemblyA.offer.id, quantity: 1 },
    ],
  };
  const selectionB = {
    ...selectionA,
    offerId: mainB.offer.id,
  };
  const publicResponse = await fetch(
    `${getApiUrl()}/api/ecommerce/stores-to-products/${mainA.offer.id}/quote`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        quantity: 1,
        currencyId: rub.id,
        destination,
        services: selectionA.services,
      }),
    },
  );
  expect(publicResponse.status).toBe(200);
  expect(publicResponse.headers.get("Cache-Control")).toBe("private, no-store");
  const publicQuote = (await publicResponse.json()).data;
  expect(publicQuote.issues).toEqual([]);
  expect(publicQuote).toMatchObject({
    amount: "8000.00",
  });
  const guest = await ecommerceModuleStoresToProductsApi.quote({
    data: selectionA,
  });
  const buyerQuote = await ecommerceModuleStoresToProductsApi.quote({
    data: selectionA,
    options: buyer.options,
  });
  expect(guest.amount).toBe("8000.00");
  expect(buyerQuote.amount).toBe(guest.amount);
  expect(guest.charges.map((charge) => charge.amount)).toEqual([
    "5000.00",
    "1000.00",
    "2000.00",
  ]);
  const otherSku = await ecommerceModuleStoresToProductsApi.quote({
    data: selectionB,
  });
  expect(otherSku.amount).toBe("8400.00");
  const contractorOffers = new Set([
    deliveryA.offer.id,
    deliveryB.offer.id,
    assemblyA.offer.id,
    assemblyB.offer.id,
  ]);
  expect(new Set(guest.serviceOptions.map((option) => option.offerId))).toEqual(
    contractorOffers,
  );
  expect(
    new Set(otherSku.serviceOptions.map((option) => option.offerId)),
  ).toEqual(contractorOffers);
  expect(guest.serviceOptions).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        offerId: deliveryA.offer.id,
        receiptMethod: "shipping",
      }),
      expect.objectContaining({
        offerId: deliveryB.offer.id,
        receiptMethod: "pickup",
      }),
    ]),
  );
  const automatic = await ecommerceModuleStoresToProductsApi.quote({
    data: { ...selectionB, destination: {}, services: [] },
  });
  expect(automatic.storeId).toBe(storeA.id);
  expect(automatic.destination).toEqual({});
  expect(automatic.selectedServices).toEqual([
    expect.objectContaining({ offerId: deliveryB.offer.id, quantity: 1 }),
  ]);
  expect(automatic.amount).toBe("5900.00");
  expect(automatic.charges[1]).toMatchObject({
    offerId: deliveryB.offer.id,
    amount: "500.00",
  });
  const pickupAtA = await ecommerceModuleStoresToProductsApi.quote({
    data: {
      ...selectionA,
      destination: {},
      services: automatic.selectedServices,
    },
  });
  expect(pickupAtA.storeId).toBe(storeA.id);
  expect(pickupAtA.destination).toEqual({});
  expect(pickupAtA.amount).toBe("5500.00");
  expect(pickupAtA.selectedServices).toEqual(automatic.selectedServices);
  expect(pickupAtA.charges[1]).toMatchObject({
    offerId: deliveryB.offer.id,
    amount: "500.00",
  });
  const dollars = await ecommerceModuleStoresToProductsApi.quote({
    data: { ...selectionA, currencyId: usd.id, services: [] },
  });
  expect(dollars.amount).toBeNull();
  expect(dollars.currencyIds).not.toContain(usd.id);
  const incompatible = await ecommerceModuleStoresToProductsApi.quote({
    data: {
      ...selectionA,
      currencyId: usd.id,
      services: [{ offerId: deliveryA.offer.id, quantity: 1 }],
    },
  });
  expect(incompatible.amount).toBeNull();
  expect(incompatible.currencyIds).not.toContain(usd.id);
  await expect(
    rbacModuleSubjectApi.ecommerceModuleCatalogAttributeSet({
      id: b.id,
      options: b.options,
      data: {
        owner: { type: "product", id: mainA.product.id },
        key: "price_formula",
        field: "formula",
        formula: "0",
      },
    }),
  ).rejects.toThrow();
  await expect(
    ecommerceModuleStoresToProductsApi.update({
      id: mainA.offer.id,
      data: { variant: "hidden", operator: true },
      options: buyer.options,
    }),
  ).rejects.toThrow();
  const buyerOrderPath = `/api/rbac/subjects/${buyer.id}/ecommerce-module/orders`;
  for (const method of ["POST", "GET"]) {
    await create(rbacModulePermissionApi, {
      type: "HTTP",
      method,
      path: buyerOrderPath,
    });
  }
  cleanup.unshift(() =>
    cleanupBuyerOrders(buyer.id, (id) =>
      fileStorageModuleFileApi.delete({ id, options: operator() }),
    ),
  );
  await rbacModuleSubjectApi.ecommerceModuleOrderCreate({
    id: buyer.id,
    options: buyer.options,
    data: {
      productId: mainA.product.id,
      offerId: mainA.offer.id,
      quantity: 1,
      billingModuleCurrencyId: rub.id,
      destination,
      services: selectionA.services,
    },
  });
  const orders = await rbacModuleSubjectApi.ecommerceModuleOrderList({
    id: buyer.id,
    options: buyer.options,
  });
  expect(orders).toHaveLength(1);
  const order = orders[0];
  const lines = await ecommerceModuleOrdersToProductsApi.find({
    params: {
      filters: { and: [{ column: "orderId", method: "eq", value: order.id }] },
    },
    options: operator(),
  });
  if (!lines) {
    throw new Error("Fixture lines did not return a collection");
  }
  const parents =
    await ecommerceModuleOrdersToProductsToOrdersToProductsApi.find({
      params: {
        filters: {
          and: [
            {
              column: "childLineId",
              method: "inArray",
              value: lines.map(({ id }) => id),
            },
            { column: "variant", method: "eq", value: "child" },
          ],
        },
      },
      options: operator(),
    });
  const primary = lines.find(
    (line) => !parents?.some((link) => link.childLineId === line.id),
  )!;
  await create(rbacModulePermissionApi, {
    type: "HTTP",
    method: "POST",
    path: `${buyerOrderPath}/${order.id}/selection`,
  });
  const preview = await rbacModuleSubjectApi.ecommerceModuleOrderSelection({
    id: buyer.id,
    orderId: order.id,
    options: buyer.options,
    data: { action: "preview", lineId: primary.id, selections: [selectionB] },
  });
  expect(preview.applied).toBe(false);
  expect(preview.quotes[0].amount).toBe("8400.00");
  expect(preview.comparisonQuotes?.[0].amount).toBe("8000.00");
  expect(
    (
      await ecommerceModuleOrdersToProductsToStoresToProductsApi.find({
        params: {
          filters: {
            and: [
              { column: "orderLineId", method: "eq", value: primary.id },
              { column: "variant", method: "eq", value: "selected" },
            ],
          },
        },
        options: operator(),
      })
    )?.[0]?.offerId,
  ).toBe(mainA.offer.id);
  const applied = await rbacModuleSubjectApi.ecommerceModuleOrderSelection({
    id: buyer.id,
    orderId: order.id,
    options: buyer.options,
    data: {
      action: "apply",
      lineId: primary.id,
      selections: [selectionB],
      expectedVersions: preview.quotes.map((quote) => quote.version),
      expectedSelectionUpdatedAt: new Date(
        primary.selectionUpdatedAt,
      ).toISOString(),
    },
  });
  expect(applied.applied).toBe(true);
  const updated = await ecommerceModuleOrdersToProductsApi.find({
    params: {
      filters: { and: [{ column: "orderId", method: "eq", value: order.id }] },
    },
    options: operator(),
  });
  if (!updated) {
    throw new Error("Fixture updated did not return a collection");
  }
  expect(updated).toHaveLength(3);
  const selectedOffers =
    await ecommerceModuleOrdersToProductsToStoresToProductsApi.find({
      params: {
        filters: {
          and: [
            {
              column: "orderLineId",
              method: "inArray",
              value: updated.map(({ id }) => id),
            },
            { column: "variant", method: "eq", value: "selected" },
          ],
        },
      },
      options: operator(),
    });
  expect(new Set(selectedOffers?.map((link) => link.offerId))).toEqual(
    new Set([mainB.offer.id, deliveryA.offer.id, assemblyA.offer.id]),
  );
  await rbacModuleSubjectApi.ecommerceModuleCatalogAttributeSet({
    id: a.id,
    options: a.options,
    data: {
      owner: { type: "offer", id: mainA.offer.id },
      key: "stock_quantity",
      field: "number",
      number: "0",
    },
  });
  const soldOut = await ecommerceModuleStoresToProductsApi.quote({
    data: selectionA,
  });
  expect(soldOut.availableQuantity).toBe(0);
  expect(soldOut.amount).toBeNull();
  expect(soldOut.issues).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ code: "insufficient_stock", available: 0 }),
    ]),
  );
});

async function adminActor(name: string) {
  const admin = await actor(name);
  const existing = await rbacModuleRoleApi.find({
    params: {
      filters: { and: [{ column: "slug", method: "eq", value: "admin" }] },
    },
    options: operator(),
  });
  const role =
    existing?.[0] ??
    (await create(rbacModuleRoleApi, {
      slug: "admin",
      title: "Administrator",
    }));
  await create(rbacModuleSubjectsToRolesApi, {
    subjectId: admin.id,
    roleId: role.id,
  });
  return admin;
}

it("allows direct Product CRUD for admin, denies a buyer and creates no owner or offer", async () => {
  const admin = await adminActor("catalogue-raw-admin");
  const buyer = await actor("catalogue-raw-buyer");
  const slug = `issue414-direct-product-${suffix}`;
  await expect(
    ecommerceModuleProductApi.create({
      data: { slug },
      options: buyer.options,
    }),
  ).rejects.toThrow("Permission error");
  const product = await ecommerceModuleProductApi.create({
    data: { slug },
    options: admin.options,
  });
  cleanup.unshift(async () => {
    const products = await ecommerceModuleProductApi.find({
      params: {
        filters: { and: [{ column: "id", method: "eq", value: product.id }] },
      },
      options: operator(),
    });
    if (products?.length) {
      await ecommerceModuleProductApi.delete({
        id: product.id,
        options: operator(),
      });
    }
  });
  const ownerFilter = {
    column: "ecommerceModuleProductId",
    method: "eq",
    value: product.id,
  } as const;
  const productFilter = {
    column: "productId",
    method: "eq",
    value: product.id,
  } as const;
  expect(
    await rbacModuleSubjectsToEcommerceModuleProductsApi.find({
      params: { filters: { and: [ownerFilter] } },
      options: operator(),
    }),
  ).toEqual([]);
  expect(
    await ecommerceModuleStoresToProductsApi.find({
      params: { filters: { and: [productFilter] } },
      options: operator(),
    }),
  ).toEqual([]);
  const ownership = {
    subjectId: buyer.id,
    ecommerceModuleProductId: product.id,
    variant: "owner",
  };
  await expect(
    rbacModuleSubjectsToEcommerceModuleProductsApi.create({
      data: ownership,
      options: buyer.options,
    }),
  ).rejects.toThrow("Permission error");
  const grant = await rbacModuleSubjectsToEcommerceModuleProductsApi.create({
    data: ownership,
    options: admin.options,
  });
  expect(grant).toMatchObject(ownership);
  await expect(
    ecommerceModuleProductApi.update({
      id: product.id,
      data: { adminTitle: "Buyer" },
      options: buyer.options,
    }),
  ).rejects.toThrow("Permission error");
  const updated = await ecommerceModuleProductApi.update({
    id: product.id,
    data: { adminTitle: "Admin" },
    options: admin.options,
  });
  expect(updated.adminTitle).toBe("Admin");
  await expect(
    ecommerceModuleProductApi.delete({
      id: product.id,
      options: buyer.options,
    }),
  ).rejects.toThrow("Permission error");
  await ecommerceModuleProductApi.delete({
    id: product.id,
    options: admin.options,
  });
});

it("retains held-stock checks on the scoped seller operation", async () => {
  const admin = await adminActor("catalogue-stock-admin");
  const store = await createStore(admin, {
    slug: `issue414-raw-admin-${suffix}`,
  });
  const currency = await create(billingModuleCurrencyApi, {
    slug: `issue414-raw-admin-currency-${suffix}`,
    title: "Admin test currency",
    symbol: "A",
  });
  const created = await offer(admin, {
    storeId: store.id,
    product: {
      title: { en: "Admin catalogue fixture" },
      kind: "physical",
      formula: "unit_price * quantity",
    },
    prices: [{ currencyId: currency.id, amount: "10" }],
    stockQuantity: 3,
  });
  const links = await ecommerceModuleStoresToProductsToAttributesApi.find({
    params: {
      filters: {
        and: [
          {
            column: "storesToProductsId",
            method: "eq",
            value: created.offer.id,
          },
        ],
      },
    },
    options: operator(),
  });
  const values = await Promise.all(
    (links ?? []).map((link) =>
      ecommerceModuleAttributeApi.findById({
        id: link.attributeId,
        options: operator(),
      }),
    ),
  );
  const stock = values.find(
    (attribute) => attribute?.adminTitle === "stock_quantity",
  );
  expect(stock).toBeDefined();
  const order = await create(ecommerceModuleOrderApi, {});
  const intent = await create(billingModulePaymentIntentApi, { amount: 1 });
  const allocation = await create(
    ecommerceModuleOrdersToBillingModulePaymentIntentsApi,
    {
      orderId: order.id,
      billingModulePaymentIntentId: intent.id,
      reservationQuantity: 2,
      reservationStatus: "held",
    },
  );
  await create(
    ecommerceModuleOrdersToBillingModulePaymentIntentsToStoresToProductsApi,
    {
      orderPaymentAllocationId: allocation.id,
      offerId: created.offer.id,
      variant: "accepted",
    },
  );
  const mutate = (number: string) =>
    rbacModuleSubjectApi.ecommerceModuleStoreFindByIdAttributeFindByIdUpdate({
      id: admin.id,
      options: admin.options,
      ecommerceModuleStoreId: store.id,
      ecommerceModuleAttributeId: stock!.id,
      data: { number },
    });
  await expect(mutate("1")).rejects.toThrow("outstanding reservations");
  await mutate("2");
  expect(
    (
      await ecommerceModuleAttributeApi.findById({
        id: stock!.id,
        options: operator(),
      })
    )?.number,
  ).toBe("2");
});
