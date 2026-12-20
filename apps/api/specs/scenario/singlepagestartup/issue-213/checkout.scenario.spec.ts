/**
 * BDD Suite: Checkout and cart edits across API instances
 * Given two processes sharing the buyer’s cart
 * When a purchase or cart change reaches both instances
 * Then the customer sees one purchase and one consistent cart.
 */
import { randomUUID } from "node:crypto";
import qs from "qs";
import { getPostgresClient } from "@sps/shared-backend-database-config";
import { getCartStateFromDb } from "../issue-152/test-utils/db";
import {
  apiPair,
  concurrentRequests,
  ok,
  purchaseHistory,
  request,
} from "./api";
import { createCheckoutFixture, orderIds } from "./checkout-fixture";

interface ICheckoutResult {
  data: {
    billingModule: {
      invoices: { id: string; amount: number; status: string }[];
    };
  };
}

const [primary, secondary] = apiPair();
let fixture: Awaited<ReturnType<typeof createCheckoutFixture>> | undefined;

beforeEach(async () => {
  fixture = await createCheckoutFixture(primary);
});

afterEach(async () => {
  const current = fixture;
  fixture = undefined;
  await current?.cleanup();
});

afterAll(async () => {
  await getPostgresClient().end();
});

it("returns one settled invoice and one order for the same free purchase across two API processes", async () => {
  const { buyer, product } = fixture!;
  await ok(primary, {
    method: "PATCH",
    path: `/api/ecommerce/attributes/${product.attributeId}`,
    operator: true,
    data: { number: "0" },
  });
  const filters = {
    and: [{ column: "productId", method: "eq", value: product.productId }],
  };
  const {
    data: [offer],
  } = await ok<{ data: { id: string }[] }>(primary, {
    path: `/api/ecommerce/stores-to-products?${qs.stringify({ filters })}`,
    operator: true,
  });
  const selection = { quantity: 1, currencyId: product.currencyId };
  const quotes = await concurrentRequests(
    [primary, secondary].map((host) =>
      ok<{ data: { amount: number | string | null; version: string } }>(host, {
        method: "POST",
        path: `/api/ecommerce/stores-to-products/${offer.id}/quote`,
        json: selection,
        operator: true,
      }),
    ),
  );
  for (const quote of quotes) {
    expect(quote.data.amount).not.toBeNull();
    expect(Number(quote.data.amount)).toBe(0);
  }
  expect(quotes[0].data.version).toBe(quotes[1].data.version);
  const path = `/api/rbac/subjects/${buyer.id}/ecommerce-module/products/${product.productId}/checkout`;
  const data = {
    offerId: offer.id,
    storeId: product.storeId,
    billingModuleCurrencyId: product.currencyId,
    quantity: 1,
    expectedQuoteVersion: quotes[0].data.version,
    // The local free checkout settles without calling an external provider.
    provider: "stripe",
    email: `${randomUUID()}@example.invalid`,
    requestId: randomUUID(),
  };
  const start = { method: "POST" as const, path, jwt: buyer.jwt, data };
  const attempts = await concurrentRequests(
    [primary, secondary].map((host) => request<ICheckoutResult>(host, start)),
  );
  expect(attempts.map(({ status }) => status)).toContain(200);
  for (const attempt of attempts) {
    expect([200, 409]).toContain(attempt.status);
  }
  const accepted = attempts.find(({ status }) => status === 200)!.body.data
    .billingModule.invoices;
  expect(accepted).toEqual([
    expect.objectContaining({ status: "paid", amount: 0 }),
  ]);
  const ids = await orderIds(buyer.id);
  expect(ids).toHaveLength(1);
  const checkPurchase = async (host: URL) => {
    expect(await purchaseHistory(host, buyer)).toMatchObject([
      {
        id: ids[0],
        purchaseDetails: {
          invoiceShares: [
            { invoiceId: accepted[0].id, status: "paid", invoiceAmount: 0 },
          ],
        },
      },
    ]);
  };
  await checkPurchase(secondary);
  for (const host of [primary, secondary]) {
    const replay = await ok<ICheckoutResult>(host, start);
    expect(replay.data.billingModule.invoices.map(({ id }) => id)).toEqual([
      accepted[0].id,
    ]);
  }
  const changed = await request(secondary, {
    ...start,
    data: { ...data, quantity: 2 },
  });
  expect(changed.status).toBe(409);
  for (const host of [primary, secondary]) await checkPurchase(host);
  expect(await orderIds(buyer.id)).toEqual(ids);
});

it("adds a product once across two processes and keeps the cart deleted after a competing update", async () => {
  const { buyer, product } = fixture!;
  const path = `/api/rbac/subjects/${buyer.id}/ecommerce-module/orders`;
  const add = (host: URL) =>
    request(host, {
      method: "POST",
      path,
      jwt: buyer.jwt,
      data: {
        quantity: 2,
        storeId: product.storeId,
        productId: product.productId,
        billingModule: { currency: { id: product.currencyId } },
      },
    });
  const attempts = await concurrentRequests([add(primary), add(secondary)]);
  expect(
    attempts.filter(({ status }) => status >= 200 && status < 300),
  ).toHaveLength(1);
  expect(attempts.filter(({ status }) => status === 409)).toHaveLength(1);
  const state = await getCartStateFromDb({
    subjectId: buyer.id,
    productId: product.productId,
  });
  expect(state.cartOrders).toHaveLength(1);
  expect(state.ordersToProducts).toHaveLength(1);
  const orderId = state.cartOrders[0].id;
  const lineId = state.ordersToProducts[0].id;
  const quantity = (host: URL) =>
    ok<{ data: number }>(host, { path: `${path}/quantity`, jwt: buyer.jwt });
  expect((await quantity(secondary)).data).toBe(2);
  const update = (next: number) => ({
    method: "PATCH" as const,
    path: `${path}/${orderId}`,
    jwt: buyer.jwt,
    data: { ordersToProducts: [{ id: lineId, quantity: next }] },
  });
  await ok(primary, update(3));
  expect((await quantity(secondary)).data).toBe(3);
  const [competing, removed] = await concurrentRequests([
    request(primary, update(4)),
    request(secondary, {
      method: "DELETE",
      path: `${path}/${orderId}`,
      jwt: buyer.jwt,
    }),
  ]);
  expect([200, 403, 404, 409]).toContain(competing.status);
  expect(removed.status).toBe(200);
  for (const host of [primary, secondary]) {
    expect((await quantity(host)).data).toBe(0);
  }
  expect(await orderIds(buyer.id)).toEqual([]);
});
