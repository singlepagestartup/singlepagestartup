import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const root = ".nx/issue-448-local";
const f = JSON.parse(await readFile(root + "/browser-user.json", "utf8"));
const host = process.env.HOST_SERVICE_URL || "http://127.0.0.1:24449";
const api = process.env.API_SERVICE_URL || "http://127.0.0.1:24448";
const out = root + "/screenshots";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
let current;
const errors = [];
const endpoint = (actor) =>
  api + "/api/rbac/subjects/" + actor.id + "/billing-module/accounts";
async function session(actor) {
  const page = await browser.newPage({
    viewport: { width: 1150, height: 890 },
    locale: "ru-RU",
  });
  current = page;
  page.setDefaultTimeout(60000);
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
  await page
    .context()
    .addCookies([{ name: "rbac.subject.jwt", value: actor.token, url: host }]);
  return page;
}
async function open(page, path) {
  const response = await page.goto(host + path, {
    waitUntil: "domcontentloaded",
    timeout: 720000,
  });
  assert.equal(response?.status(), 200, path);
}
async function command(page, actor, data) {
  const result = await page.request.post(endpoint(actor), {
    headers: { authorization: "Bearer " + actor.token },
    data: { data },
  });
  const body = await result.json();
  assert.equal(
    result.status(),
    200,
    JSON.stringify({ operation: data.operation, message: body.message }),
  );
  return body.data;
}
async function select(page, scope, label, name) {
  await scope.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name, exact: true }).click();
}
function revision(editor, sku, versionId) {
  return editor.locator("article").filter({
    has: editor
      .page()
      .getByText(sku + " · Версия " + versionId, { exact: true }),
  });
}
async function publish(page, editor, offerId) {
  const [http] = await Promise.all([
    page.waitForResponse(
      (r) =>
        r.request().method() === "POST" &&
        new URL(r.url()).pathname === new URL(endpoint(f.operator)).pathname &&
        r.request().postDataJSON()?.data?.operation === "publish" &&
        r.request().postDataJSON()?.data?.offerId === offerId,
    ),
    editor
      .getByRole("button", { name: "Опубликовать условия", exact: true })
      .click(),
  ]);
  const body = await http.json();
  assert.equal(
    http.status(),
    200,
    JSON.stringify({ offerId, message: body.message }),
  );
  assert(body.data.id);
  await editor
    .getByText("Опубликована версия " + body.data.id, { exact: true })
    .waitFor();
  return body.data.id;
}
async function term(box, name, value) {
  await box
    .getByText(name, { exact: true })
    .locator("..")
    .getByText(value, { exact: true })
    .waitFor();
}
try {
  const buyer = await session(f);
  const oldQuote = await command(buyer, f, {
    operation: "quote",
    kind: "exchange",
    mode: "debit",
    walletId: f.walletId,
    recipientWalletId: f.walletId,
    offerId: f.fxOfferId,
    currencyId: f.usdId,
    targetCurrencyId: f.rubId,
    quantity: "1",
    purpose: "Operator history check",
  });
  assert.equal(oldQuote.side, "bid");
  assert.equal(oldQuote.credit.amount, "90");
  const receipt = await command(buyer, f, {
    operation: "confirm",
    walletId: f.walletId,
    quoteId: oldQuote.id,
    operationKey: randomUUID(),
  });
  assert(receipt.receiptId && receipt.orderId);
  const operator = await session(f.operator);
  const history = (offerId) =>
    command(operator, f.operator, {
      operation: "priceHistory",
      storeId: f.storeId,
      offerId,
    });
  const [oldTransfer] = await history(f.transferOfferId);
  const [oldFx] = await history(f.fxOfferId);
  assert(oldTransfer && oldFx);
  assert.deepEqual(oldTransfer.fees, []);
  assert.equal(oldFx.versionId, oldQuote.versionId);

  await open(operator, "/ru/ecommerce/stores/bank-448/settings");
  const summary = operator
    .locator("summary")
    .filter({ hasText: /^Предложения и тарифы банка$/ });
  const editor = summary.locator("..");
  await summary.click();
  await select(operator, editor, "SKU", "transfer448");
  await revision(editor, "transfer448", oldTransfer.versionId)
    .getByText("Без комиссии", { exact: true })
    .waitFor();
  await editor
    .getByRole("button", { name: "Добавить комиссию", exact: true })
    .click();
  await select(operator, editor, "Цена услуги", "Процент");
  await editor.getByLabel("Ставка, %", { exact: true }).fill("1,5");
  const refundable = {
    name: "Возвращать комиссию при возврате",
    exact: true,
  };
  const checkbox = editor.getByRole("checkbox", {
    ...refundable,
    checked: false,
  });
  await checkbox.waitFor();
  await checkbox.focus();
  await operator.keyboard.press("Space");
  await editor
    .getByRole("checkbox", { ...refundable, checked: true })
    .locator("svg")
    .waitFor();
  await editor
    .getByText("Комиссия в примере · 15 USD", { exact: true })
    .waitFor();
  const transferVersion = await publish(operator, editor, f.transferOfferId);
  assert.notEqual(transferVersion, oldTransfer.versionId);
  const [newTransfer, ...previousTransfers] = await history(f.transferOfferId);
  assert.equal(newTransfer.versionId, transferVersion);
  assert(previousTransfers.some((v) => v.versionId === oldTransfer.versionId));
  assert.deepEqual(
    newTransfer.fees.map((v) => [
      v.kind,
      v.value,
      v.basis,
      v.payer,
      v.refundable,
    ]),
    [["percentage", "1.5", "source", "sender", true]],
  );
  const newTransferRow = revision(editor, "transfer448", transferVersion);
  await newTransferRow
    .getByText(/1\.5 % · со списания · платит отправитель/)
    .waitFor();
  await revision(editor, "transfer448", oldTransfer.versionId)
    .getByText("Без комиссии", { exact: true })
    .waitFor();
  await editor
    .getByRole("heading", { name: "История условий" })
    .locator("..")
    .screenshot({ path: out + "/operator-transfer-history.png" });
  const transfer = await command(buyer, f, {
    operation: "quote",
    kind: "transfer",
    mode: "credit",
    walletId: f.walletId,
    recipientWalletId: f.recipientWalletId,
    currencyId: f.usdId,
    targetCurrencyId: f.usdId,
    offerId: f.transferOfferId,
    quantity: "10",
    purpose: "Operator fee check",
  });
  assert.equal(transfer.versionId, transferVersion);
  assert.deepEqual(
    [transfer.debit.amount, transfer.credit.amount, transfer.fees[0].amount],
    ["10.15", "10", "0.15"],
  );

  await select(operator, editor, "SKU", "fx448");
  const originalFxRow = revision(editor, "fx448", oldFx.versionId);
  await originalFxRow
    .getByText("RUB / USD · Покупка " + oldFx.bid + " · Продажа " + oldFx.ask, {
      exact: true,
    })
    .waitFor();
  await editor.getByLabel(/^Банк покупает/).fill("91");
  await editor.getByLabel(/^Банк продаёт/).fill("94");
  const fxVersion = await publish(operator, editor, f.fxOfferId);
  const [newFx, ...previousFx] = await history(f.fxOfferId);
  assert.equal(newFx.versionId, fxVersion);
  assert.notEqual(fxVersion, oldFx.versionId);
  assert.deepEqual([Number(newFx.bid), Number(newFx.ask)], [91, 94]);
  assert(
    previousFx.some(
      (v) =>
        v.versionId === oldFx.versionId &&
        v.bid === oldFx.bid &&
        v.ask === oldFx.ask,
    ),
  );
  await revision(editor, "fx448", fxVersion)
    .getByText("RUB / USD · Покупка " + newFx.bid + " · Продажа " + newFx.ask, {
      exact: true,
    })
    .waitFor();
  await originalFxRow
    .getByText("RUB / USD · Покупка " + oldFx.bid + " · Продажа " + oldFx.ask, {
      exact: true,
    })
    .waitFor();
  await editor
    .getByRole("heading", { name: "История условий" })
    .locator("..")
    .screenshot({ path: out + "/operator-exchange-history.png" });

  const currentQuote = await command(buyer, f, {
    operation: "quote",
    kind: "exchange",
    mode: "debit",
    walletId: f.walletId,
    recipientWalletId: f.walletId,
    offerId: f.fxOfferId,
    currencyId: f.usdId,
    targetCurrencyId: f.rubId,
    quantity: "1",
    purpose: "Current published price",
  });
  assert.deepEqual(
    [currentQuote.versionId, currentQuote.credit.amount],
    [fxVersion, "91"],
  );
  current = buyer;
  await open(buyer, "/ru/rbac/subjects/orders/" + receipt.orderId);
  const settlements = buyer
    .getByRole("heading", { name: "Расчёты по заказу", exact: true })
    .locator("..");
  const terms = settlements
    .locator("dl")
    .filter({ has: buyer.getByText("Принятый курс", { exact: true }) });
  await term(terms, "Версия предложения", oldFx.versionId);
  await term(terms, "Принятый курс", "90 RUB / USD");
  await term(terms, "Списано", "1 USD");
  await term(terms, "Зачислено", "90 RUB");
  await settlements
    .getByText("Квитанция № " + receipt.receiptId, { exact: true })
    .first()
    .waitFor();
  await terms.screenshot({ path: out + "/operator-prior-customer-order.png" });
  assert.deepEqual(errors, []);
  console.log(
    "PASS Host Store operator published transfer448 1.5% and fx448 91/94, both UI histories retain previous versions, earlier customer order still shows 1 USD at 90",
  );
} catch (error) {
  if (current) {
    await current
      .screenshot({ path: out + "/operator-failure.png", timeout: 10000 })
      .catch(() => {});
    console.log(
      "Operator smoke alerts",
      await current
        .getByRole("alert")
        .allTextContents()
        .catch(() => []),
    );
  }
  throw error;
} finally {
  await browser.close();
}
