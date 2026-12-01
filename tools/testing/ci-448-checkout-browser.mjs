import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const root = ".nx/issue-448-local";
const f = JSON.parse(await fs.readFile(root + "/checkout-user.json", "utf8"));
const host = process.env.HOST_SERVICE_URL || "http://127.0.0.1:24449";
const api = process.env.API_SERVICE_URL || "http://127.0.0.1:24448";
const endpoint = (actor) =>
  api + "/api/rbac/subjects/" + actor.id + "/billing-module/accounts";
const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const errors = [];
let lastPage;
async function openSession(actor) {
  const page = await browser.newPage({
    viewport: { width: 1150, height: 890 },
  });
  lastPage = page;
  page.setDefaultTimeout(60000);
  page.on("pageerror", (error) => errors.push(error.message.slice(0, 200)));
  await page
    .context()
    .addCookies([{ name: "rbac.subject.jwt", value: actor.token, url: host }]);
  return page;
}
async function responseFor(page, actor, operation, action) {
  const [response] = await Promise.all([
    page.waitForResponse(
      (r) =>
        r.request().method() === "POST" &&
        new URL(r.url()).pathname === new URL(endpoint(actor)).pathname &&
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
async function accountRequest(page, actor, command) {
  const options = { headers: { authorization: "Bearer " + actor.token } };
  const response = command
    ? await page.request.post(endpoint(actor), {
        ...options,
        data: { data: command },
      })
    : await page.request.get(endpoint(actor), options);
  const result = await response.json();
  assert.equal(
    response.status(),
    200,
    JSON.stringify({
      operation: command?.operation,
      status: response.status(),
      message: result.message,
    }),
  );
  return result.data;
}
function total(overview, walletId) {
  const wallet = overview.wallets.find((w) => w.id === walletId);
  assert(wallet, "Expected account in its owner's overview");
  return wallet.balances.find((b) => b.currencyId === f.currencyId)?.total;
}
function settlements(page) {
  return page
    .getByRole("heading", { name: "Расчёты по заказу", exact: true })
    .locator("..");
}
function movement(panel, purpose) {
  return panel.locator("article").filter({
    has: panel
      .page()
      .locator("strong", { hasText: new RegExp("^" + purpose + "\\s*·") }),
  });
}
async function field(panel, label, value) {
  const row = panel.getByText(label, { exact: true }).locator("..");
  await row.getByText(value, { exact: true }).waitFor();
}
async function receiptFee(panel) {
  const fee = movement(panel, "Комиссия");
  await fee
    .locator("strong")
    .filter({ hasText: /2\s+RUB/ })
    .waitFor();
  await field(fee, "Плательщик комиссии", "Покупатель");
  await field(fee, "Получатель комиссии", f.bankId);
}
try {
  const page = await openSession(f.customer);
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
  const section = cart.locator("details").filter({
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
  const prepare = await responseFor(page, f.customer, "preparePayment", () =>
    section.getByRole("button", { name: "Получить условия оплаты" }).click(),
  );
  assert.equal(prepare.result.amount, "100");
  assert.equal(prepare.result.totalDebit, "102");
  assert.equal(prepare.result.netCredit, "100");
  assert.equal(prepare.result.fees[0].payer, "sender");
  assert.equal(prepare.body.data.offerId, f.senderFeeId);
  await fs.mkdir(root + "/screenshots", { recursive: true });
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll("button")).some(
      (button) =>
        button.textContent.trim() === "Подтвердить оплату" && !button.disabled,
    ),
  );
  await section.screenshot({
    path: root + "/screenshots/checkout-accepted.png",
  });
  const paid = await responseFor(page, f.customer, "pay", () =>
    section.getByRole("button", { name: "Подтвердить оплату" }).click(),
  );
  assert.equal(paid.body.data.quoteId, prepare.result.quoteId);
  assert(paid.result.receiptId);
  const retry = await page.request.post(endpoint(f.customer), {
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
  const customerPanel = settlements(page);
  await field(customerPanel.locator(".."), "Способ оплаты", "С кошелька");
  await movement(customerPanel, "Оплата")
    .getByText("Квитанция № " + paid.result.receiptId, { exact: true })
    .waitFor();
  await receiptFee(customerPanel);
  assert.equal(
    await customerPanel.getByText("Частичный возврат", { exact: true }).count(),
    0,
  );
  await customerPanel
    .locator("..")
    .screenshot({ path: root + "/screenshots/checkout-customer-receipt.png" });
  const [customer, seller, bank] = await Promise.all([
    accountRequest(page, f.customer),
    accountRequest(page, f.seller),
    accountRequest(page, f.banker),
  ]);
  assert.deepEqual(
    [
      total(customer, f.source),
      total(seller, f.revenue),
      total(seller, f.replacement),
      total(bank, f.fees),
    ],
    ["208", "298", "0", "4"],
  );

  const sellerPage = await openSession(f.seller);
  const assignment = await accountRequest(sellerPage, f.seller, {
    operation: "assign",
    role: "revenue",
    storeId: f.merchantId,
    currencyId: f.currencyId,
    walletId: f.replacement,
  });
  assert(assignment.id);
  const assigned = await accountRequest(sellerPage, f.seller, {
    operation: "storeAccounts",
    storeId: f.merchantId,
  });
  assert.deepEqual(
    assigned
      .filter((a) => a.role === "revenue" && a.currencyId === f.currencyId)
      .map((a) => a.walletId),
    [f.replacement],
  );
  assert(f.merchantSlug);
  const sellerRoute = await sellerPage.goto(
    host +
      "/ru/ecommerce/stores/" +
      encodeURIComponent(f.merchantSlug) +
      "/orders/" +
      f.browserOrder,
    { waitUntil: "domcontentloaded", timeout: 720000 },
  );
  assert.equal(sellerRoute?.status(), 200);
  await sellerPage
    .getByRole("heading", { name: "Заказ " + f.browserOrder, exact: true })
    .waitFor();
  const sellerPanel = settlements(sellerPage);
  const purchase = movement(sellerPanel, "Оплата");
  await purchase
    .getByText("Квитанция № " + paid.result.receiptId, { exact: true })
    .waitFor();
  await field(purchase, "Осталось к возврату", "100 RUB");
  await receiptFee(sellerPanel);
  await purchase.getByText("Частичный возврат", { exact: true }).click();
  await purchase.getByLabel("Сумма возврата", { exact: true }).fill("20");
  const refund = await responseFor(sellerPage, f.seller, "refund", () =>
    purchase
      .getByRole("button", { name: "Подтвердить возврат", exact: true })
      .click(),
  );
  assert.deepEqual(refund.body.data, {
    operation: "refund",
    orderId: f.browserOrder,
    storeId: f.merchantId,
    transactionId: paid.result.receiptId,
    amount: "20",
    operationKey: refund.body.data.operationKey,
  });
  assert(refund.body.data.operationKey && refund.result.receiptId);
  await fs.writeFile(
    root + "/checkout-ui-refund.json",
    JSON.stringify({
      command: refund.body.data,
      receiptId: refund.result.receiptId,
    }),
    { mode: 0o600 },
  );
  await field(purchase, "Осталось к возврату", "80 RUB");
  await field(
    movement(sellerPanel, "Комиссия"),
    "Осталось к возврату",
    "1,6 RUB",
  );
  const returned = movement(sellerPanel, "Возврат");
  await returned
    .getByText("Квитанция № " + refund.result.receiptId, { exact: true })
    .waitFor();
  await returned
    .getByText("Исходная квитанция № " + paid.result.receiptId, { exact: true })
    .waitFor();
  await movement(sellerPanel, "Возврат комиссии")
    .locator("strong")
    .filter({ hasText: /0,4\s+RUB/ })
    .waitFor();
  await sellerPanel.screenshot({
    path: root + "/screenshots/checkout-seller-refund.png",
  });
  assert.deepEqual(errors, []);
  console.log(
    "PASS Host customer payment 100 + 2, localized receipt and fee parties; seller refund 20 + 0.4 after replacing the revenue wallet",
  );
} catch (error) {
  if (lastPage) {
    await fs.mkdir(root + "/screenshots", { recursive: true });
    await lastPage
      .screenshot({ path: root + "/screenshots/checkout-failure.png" })
      .catch(() => {});
    console.error(
      "Visible checkout alerts:",
      await lastPage
        .getByRole("alert")
        .allTextContents()
        .catch(() => []),
    );
  }
  throw error;
} finally {
  await browser.close();
}
