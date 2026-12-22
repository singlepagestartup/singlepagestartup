/**
 * BDD Scenario: a buyer's saved cart (#152).
 *
 * Given: a signed-in buyer and a separate guest have empty carts.
 * When: the buyer adds three units of a priced product and signs in again.
 * Then: the same order, product, quantity and currency total appear on both
 *       reads. The guest's cart stays empty and the buyer's details are private.
 */
import { cleanScenarioRecords } from "../../../test-utils/cleanup";
import { authenticateScenarioSubject } from "../test-utils/auth";
import {
  createCartGuest,
  createCartOrder,
  createCartScenarioFixtures,
  readCart,
  removeFixtureCart,
  requireEmptyCart,
} from "../test-utils/fixtures";
import { requestApi } from "../test-utils/http";

async function signIn() {
  const { id, jwt } = await authenticateScenarioSubject();
  return { subjectId: id, jwt };
}

it("refreshes warmed cart reads and preserves the buyer's order across sign-in without changing another visitor's cart", async () => {
  const unitPrice = 200;
  const quantity = 3;
  const empty = { orders: [], details: [], quantity: 0, totals: [] };
  const buyer = await signIn();
  await requireEmptyCart(buyer);
  expect(await readCart(buyer)).toEqual(empty);

  const guest = await createCartGuest(buyer.subjectId);
  const cleanup = [guest.cleanup];
  try {
    expect(await readCart(guest)).toEqual(empty);
    const fixtures = await createCartScenarioFixtures(unitPrice);
    const { productId, currencyId, storeId } = fixtures;
    cleanup.unshift(
      () => removeFixtureCart(buyer, productId),
      fixtures.cleanup,
    );
    await createCartOrder({
      ...buyer,
      productId,
      storeId,
      currencyId,
      quantity,
    });

    const current = await readCart(buyer);
    const orderId = current.orders[0]?.id;
    expect(orderId).toBeTruthy();
    const order = { id: orderId, type: "cart", status: "new" };
    const total = {
      billingModuleCurrency: { id: currencyId },
      total: unitPrice * quantity,
    };
    const expected = {
      orders: [order],
      details: [
        {
          ...order,
          cartDetails: {
            lines: [{ productId, quantity }],
            billingModuleCurrencyId: currencyId,
            totals: [total],
          },
        },
      ],
      quantity,
      totals: [{ ...total, orders: [{ id: orderId }] }],
    };
    expect(current).toMatchObject(expected);
    expect(await readCart(guest)).toEqual(empty);

    const denied = await requestApi<{ data?: unknown }>({
      method: "GET",
      path: `/api/rbac/subjects/${buyer.subjectId}/ecommerce-module/orders?includeCartDetails=true`,
      token: guest.jwt,
    });
    expect(denied.status).toBe(401);
    expect(denied.payload.data ?? null).toBeNull();

    const returningBuyer = await signIn();
    expect(returningBuyer.subjectId).toBe(buyer.subjectId);
    expect(await readCart(returningBuyer)).toMatchObject(expected);
  } finally {
    await cleanScenarioRecords(cleanup);
  }
});
