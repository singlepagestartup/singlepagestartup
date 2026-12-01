import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const root = ".nx/issue-448-local";
const f = JSON.parse(await fs.readFile(root + "/checkout-user.json", "utf8"));
const host = process.env.HOST_SERVICE_URL || "http://127.0.0.1:24449";
const endpoint =
  (process.env.API_SERVICE_URL || "http://127.0.0.1:24448") +
  "/api/rbac/subjects/" +
  f.customer.id +
  "/billing-module/accounts";
const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1150, height: 890 },
  });
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message.slice(0, 200)));
  await page
    .context()
    .addCookies([
      { name: "rbac.subject.jwt", value: f.customer.token, url: host },
    ]);
  async function responseFor(operation, action) {
    const [response] = await Promise.all([
      page.waitForResponse(
        (r) =>
          r.request().method() === "POST" &&
          new URL(r.url()).pathname === new URL(endpoint).pathname &&
          r.request().postDataJSON()?.data?.operation === operation &&
          r.request().postDataJSON()?.data?.orderId === f.browserOrder,
      ),
      action(),
    ]);
    const result = await response.json();
    assert.equal(
      response.status(),
      200,
      JSON.stringify({
        operation,
        status: response.status(),
        message: result.message,
      }),
    );
    return { result: result.data, body: response.request().postDataJSON() };
  }
  const route = await page.goto(host + "/ru/rbac/subjects/orders", {
    waitUntil: "domcontentloaded",
    timeout: 720000,
  });
  assert.equal(route?.status(), 200);
  await page
    .getByRole("button", { name: "Открыть корзину", exact: true })
    .filter({ visible: true })
    .first()
    .click();
  const cart = page.getByRole("dialog", { name: "Корзина" });
  const section = cart
    .locator("details")
    .filter({
      has: page.locator("summary", {
        hasText: /С кошелька.*Checkout merchant/,
      }),
    });
  await section.locator("summary").click();
  await section.getByRole("combobox", { name: "Банковская услуга" }).click();
  await page
    .getByRole("option", { name: "checkout-sender-2", exact: true })
    .click();
  await section.getByText(/Итого спишется.*102/).waitFor();
  const prepare = await responseFor("preparePayment", () =>
    section.getByRole("button", { name: "Получить условия оплаты" }).click(),
  );
  assert.equal(prepare.result.amount, "100");
  assert.equal(prepare.result.totalDebit, "102");
  assert.equal(prepare.result.netCredit, "100");
  assert.equal(prepare.result.fees[0].payer, "sender");
  assert.equal(prepare.body.data.offerId, f.senderFeeId);
  await fs.mkdir(root + "/screenshots", { recursive: true });
  await section.screenshot({
    path: root + "/screenshots/checkout-accepted.png",
  });
  const paid = await responseFor("pay", () =>
    section.getByRole("button", { name: "Подтвердить оплату" }).click(),
  );
  assert.equal(paid.body.data.quoteId, prepare.result.quoteId);
  assert(paid.result.receiptId);
  const retry = await page.request.post(endpoint, {
    data: paid.body,
    headers: { authorization: "Bearer " + f.customer.token },
  });
  assert.equal(retry.status(), 200);
  assert.equal((await retry.json()).data.receiptId, paid.result.receiptId);
  const details = await page.goto(
    host + "/ru/rbac/subjects/orders/" + f.browserOrder,
    { waitUntil: "domcontentloaded", timeout: 720000 },
  );
  assert.equal(details?.status(), 200);
  const visibleReceipt = page
    .getByText("Квитанция № " + paid.result.receiptId, { exact: true })
    .first();
  await visibleReceipt.waitFor();
  await visibleReceipt.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: root + "/screenshots/checkout-customer-receipt.png",
  });
  assert.deepEqual(errors, []);
  console.log(
    "PASS Host customer cart: 100 + 2 bank fee, quoted then confirmed, same receipt on replay and on the customer order page",
  );
} finally {
  await browser.close();
}
