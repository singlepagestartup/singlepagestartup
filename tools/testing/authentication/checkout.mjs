import assert from "node:assert/strict";

function required(value, label) {
  assert.equal(typeof value, "string", "Missing " + label);
  assert.ok(value.trim(), "Empty " + label);
  return value;
}

function checkOffer(actual, expected) {
  for (const field of ["product", "currency", "total"]) {
    const observed = required(actual?.[field], "observed " + field);
    const selected = required(expected[field], "selected " + field);
    if (field === "total") {
      const amount = (text) => text.replace(/\s+/gu, " ").replace(",", ".");
      assert.equal(amount(observed), amount(selected), field);
    } else {
      assert.equal(observed, selected, field);
    }
  }
}

// A project may open a cart dialog or a separate checkout page. The reader
// gets only the visible page, never the expected selection.
export async function checkoutAfterLogin(page, account, expected, steps) {
  await steps.signInForCheckout(page, account);
  const review = async () => {
    const cart = await steps.openCart(page);
    checkOffer(await steps.readCart(cart), expected);
  };
  await review();
  await page.reload({ waitUntil: "domcontentloaded" });
  await review();
}

export function checkSubscription(actual, selected) {
  checkOffer(actual, { ...selected, total: selected.price });
  assert.equal(actual.quantity, 1, "quantity");
  assert.equal(
    actual.href,
    required(selected.href, "product URL"),
    "product URL",
  );
  assert.equal(actual.seller, required(selected.seller, "seller"), "seller");
  assert.equal(actual.lineTotal, selected.price, "line total");
}

export function checkOwnedOrder(rows, order) {
  assert.deepEqual(
    rows.map((row) => row.id),
    [required(order, "order")],
  );
}
