/**
 * BDD Suite: buyer checks inherited by a different storefront.
 * Given: a selected offer and a project with its own checkout page.
 * When: a buyer signs in and reloads the checkout.
 * Then: either UI preserves the selection and rejects missing or changed results.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { browserSteps } from "./browser-steps.mjs";
import {
  checkOwnedOrder,
  checkSubscription,
  checkoutAfterLogin,
} from "./authentication/checkout.mjs";

const selection = {
  product: "Monthly course",
  currency: "RUB",
  total: "990 ₽",
};
const base = {
  signInForCheckout(page) {
    page.signedIn = true;
  },
  openCart(page) {
    return page.dialog;
  },
  readCart(cart) {
    return cart;
  },
};
function storefront(overrides = {}) {
  return browserSteps(base, { version: 1, steps: overrides });
}
const direct = { openCart: (page) => page.checkout };

test("a project inherits login and reading, replaces navigation and can restore the dialog", async () => {
  const page = { checkout: { ...selection }, async reload() {} };
  await checkoutAfterLogin(page, {}, selection, storefront(direct));
  assert.equal(page.signedIn, true);
  await checkoutAfterLogin(
    { dialog: { ...selection }, async reload() {} },
    {},
    selection,
    storefront(),
  );
});

test("a failed project action cannot pass through the working default dialog", async () => {
  const steps = storefront({
    openCart: async () => {
      throw new Error("Missing checkout page");
    },
  });
  await assert.rejects(
    checkoutAfterLogin({ dialog: selection }, {}, selection, steps),
    /Missing checkout page/,
  );
});

test("an unknown step, non-function or incompatible version fails before the journey", () => {
  assert.throws(() => browserSteps(base, null), /version/);
  assert.throws(() => storefront(new Map()), /steps object/);
  assert.throws(
    () => browserSteps(base, { version: 1, steps: {}, skip: true }),
    /skip/,
  );
  assert.throws(() => storefront({ openBasket() {} }), /openBasket/);
  assert.throws(() => storefront({ openCart: true }), /openCart/);
  assert.throws(() => browserSteps(base, { version: 2, steps: {} }), /version/);
});

for (const [step, route] of [
  ["Singlepage", "dialog"],
  ["Startup", "checkout"],
]) {
  test(
    step + " rejects a changed or missing selection after reload",
    async () => {
      for (const changed of [
        { currency: "USD" },
        { total: "991 ₽" },
        { product: "Another course" },
        null,
      ]) {
        const page = {
          [route]: { ...selection },
          async reload() {
            this[route] = changed && { ...selection, ...changed };
          },
        };
        await assert.rejects(
          checkoutAfterLogin(
            page,
            {},
            selection,
            storefront(route === "dialog" ? {} : direct),
          ),
          assert.AssertionError,
        );
      }
    },
  );
}

test("ten units cannot pass as one even when the displayed total stays unchanged", () => {
  const selected = {
    ...selection,
    price: selection.total,
    seller: "School",
    href: "/course",
  };
  const actual = { ...selected, lineTotal: selected.price, quantity: 1 };
  checkSubscription(actual, selected);
  assert.throws(
    () => checkSubscription({ ...actual, quantity: 10 }, selected),
    /quantity/,
  );
});

test("the order response must contain only the buyer's order", () => {
  checkOwnedOrder([{ id: "mine" }], "mine");
  for (const rows of [
    [],
    [{ id: "other" }],
    [{ id: "mine" }, { id: "other" }],
  ]) {
    assert.throws(() => checkOwnedOrder(rows, "mine"), assert.AssertionError);
  }
});
