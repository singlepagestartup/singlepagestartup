import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs/promises";

const root = ".nx/issue-448-local";
const f = JSON.parse(await fs.readFile(root + "/precision-user.json", "utf8"));
const out = root + "/screenshots";
await fs.mkdir(out, { recursive: true });
const host = "http://127.0.0.1:24449";
const walletUrl = host + "/ru/rbac/subjects/wallets";
const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await browser.newPage({ viewport: { width: 1150, height: 890 } });
page.setDefaultTimeout(45000);
page.setDefaultNavigationTimeout(720000);
const errors = [];
const confirms = [];
page.on("pageerror", (error) => errors.push(error.message.slice(0, 200)));
page.on("request", (r) => {
  if (
    new URL(r.url()).pathname.endsWith("/billing-module/accounts") &&
    r.postDataJSON()?.data?.operation === "confirm"
  )
    confirms.push(r.postDataJSON().data.quoteId);
});
const button = (name, scope = page) =>
  scope.getByRole("button", { name, exact: true });
async function choose(name, option) {
  await page.getByRole("combobox", { name, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}
async function accountCommand(op, action, expectedStatus = 200) {
  const [http] = await Promise.all([
    page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname.endsWith("/billing-module/accounts") &&
        r.request().postDataJSON()?.data?.operation === op,
    ),
    action(),
  ]);
  assert.equal(http.status(), expectedStatus, op);
  const response = await http.json();
  return { data: response.data, body: http.request().postDataJSON().data };
}
async function fromSettings(mobile) {
  assert.equal(
    (
      await page.goto(host + "/ru/rbac/subjects/settings", {
        waitUntil: "domcontentloaded",
      })
    )?.status(),
    200,
  );
  await page
    .getByRole("heading", { name: "Настройки аккаунта", exact: true })
    .waitFor();
  await Promise.all([
    page.waitForURL(walletUrl, { waitUntil: "domcontentloaded" }),
    mobile
      ? choose("Раздел настроек", "Переводы")
      : page.getByRole("link", { name: "Переводы", exact: true }).click(),
  ]);
  await page
    .getByRole("heading", { name: "Счета и валюты", exact: true })
    .waitFor();
}
const settings = page
  .locator("details")
  .filter({ has: page.getByText("Настройки счёта", { exact: true }) });
async function openSettings() {
  const summary = settings.locator("summary");
  await summary.waitFor();
  if (!(await settings.evaluate((el) => el.open))) await summary.click();
}
async function createWallet(title, mode, currencies) {
  await openSettings();
  await button("Открыть другой счёт", settings).click();
  await settings.getByLabel("Название счёта").fill(title);
  const label = mode === "single" ? "Одна валюта" : "Несколько валют";
  await choose("Режим счёта", label);
  const role = mode === "single" ? "radio" : "checkbox";
  for (const [code] of currencies) {
    const control = settings.getByRole(role, { name: code, exact: true });
    assert(await control.isVisible());
    await control.focus();
    await control.press("Space");
    assert.equal(await control.getAttribute("aria-checked"), "true");
    assert.equal(
      await control.locator("..").getAttribute("data-selected"),
      "true",
    );
  }
  const created = await accountCommand("create", () =>
    button("Открыть счёт", settings).click(),
  );
  assert.equal(created.body.mode, mode);
  assert.deepEqual(
    created.body.currencyIds.slice().sort(),
    currencies.map(([, id]) => id).sort(),
  );
  await choose("Счёт", title);
  await openSettings();
  await settings.getByText("Владелец · " + f.id, { exact: true }).waitFor();
  await settings
    .getByText("Номер счёта · " + created.data.id, { exact: true })
    .waitFor();
  await settings.getByText("Банк · Без банка", { exact: true }).waitFor();
  assert.equal(
    (
      await settings.getByRole("combobox", { name: "Режим счёта" }).innerText()
    ).trim(),
    label,
  );
  const checked = await settings
    .getByRole(role, { checked: true })
    .evaluateAll((nodes) =>
      nodes.map((el) => el.closest("label").textContent.trim()).sort(),
    );
  assert.deepEqual(checked, currencies.map(([code]) => code).sort());
}
const active = page
  .locator("form")
  .filter({ has: page.getByLabel("Основание") });
async function transfer(code, recipient, quantity, purpose) {
  await page
    .getByRole("button", { name: new RegExp("^" + code + "\\b") })
    .click();
  await button("Перевести").click();
  await active.getByLabel("Счёт получателя").fill(recipient);
  await active.locator('input[inputmode="decimal"]').fill(quantity);
  await active.getByLabel("Основание").fill(purpose);
}
const tiny = "0.000000000000000001";
const localTiny = tiny.replace(".", ",");
const historyRow = page
  .getByRole("button")
  .filter({ has: page.getByText("Перевод", { exact: true }) })
  .filter({ has: page.getByText("-" + localTiny + " T18", { exact: true }) });
async function openHistorical(id) {
  await historyRow.click();
  const article = page
    .locator("article")
    .filter({
      has: page.getByRole("heading", {
        name: "Квитанция № " + id,
        exact: true,
      }),
    })
    .last();
  await article
    .getByText("Исполнитель · Банк точных переводов", { exact: true })
    .waitFor();
  await article
    .getByText("Принятая сумма · " + localTiny, { exact: true })
    .waitFor();
  const line = article
    .getByText(f.sender + " · T18", { exact: true })
    .locator("..");
  await line
    .getByText(
      "Списано " + localTiny + " · Зачислено 0 · Изменение -" + localTiny,
      { exact: true },
    )
    .waitFor();
  return article;
}
try {
  await page
    .context()
    .addCookies([{ name: "rbac.subject.jwt", value: f.token, url: host }]);
  for (const width of [1150, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 890 });
    await fromSettings(width === 390);
    await choose("Счёт", f.title);
    await openSettings();
    await settings
      .getByText("Банк · Банк точных переводов", { exact: true })
      .waitFor();
    await createWallet("RUB " + width, "single", [["RUB", f.rubId]]);
    await createWallet("T18 и USD " + width, "multi", [
      ["T18", f.precisionId],
      ["USD", f.usdId],
    ]);
  }
  await choose("Счёт", f.title);
  await transfer("T18", f.tinyRecipient, localTiny, "Один минимальный шаг");
  const quoted = await accountCommand("quote", () =>
    button("Получить котировку", active).click(),
  );
  assert.deepEqual(
    [quoted.body.quantity, quoted.data.debit.amount, quoted.data.credit.amount],
    [tiny, tiny, tiny],
  );
  const terms = active
    .locator("dl")
    .filter({ has: page.getByText("Спишется", { exact: true }) });
  for (const label of ["Запрошенная сумма", "Спишется", "Поступит"]) {
    const row = terms.getByText(label, { exact: true }).locator("..");
    await row.getByText(localTiny + " T18", { exact: true }).waitFor();
  }
  await terms.getByText("Без комиссии", { exact: true }).waitFor();
  await terms.screenshot({ path: out + "/precision-18-quote.png" });
  const posted = await accountCommand("confirm", () =>
    button("Подтвердить", active).click(),
  );
  assert(posted.data.receiptId);
  await page
    .getByText(
      "Списано " + localTiny + " T18 · Поступило " + localTiny + " T18",
      { exact: true },
    )
    .waitFor();
  await page.reload({ waitUntil: "domcontentloaded" });
  await choose("Счёт", f.title);
  const historical = await openHistorical(posted.data.receiptId);
  await historical.screenshot({ path: out + "/precision-18-receipt.png" });
  assert.deepEqual(confirms, [quoted.data.id]);

  await transfer("USD", f.rubRecipient, "1", "Проверка валюты получателя");
  await accountCommand(
    "quote",
    () => button("Получить котировку", active).click(),
    400,
  );
  const denial = active.getByRole("alert");
  await denial
    .filter({ hasText: "Счёт получателя принимает только RUB." })
    .waitFor();
  assert.equal(
    (await denial.innerText()).trim(),
    "Счёт получателя принимает только RUB.",
  );
  assert.equal(await button("Подтвердить", active).count(), 0);
  assert.equal(await active.locator("dl").count(), 0);
  await denial.screenshot({ path: out + "/precision-unsupported-usd.png" });
  await page.reload({ waitUntil: "domcontentloaded" });
  await choose("Счёт", f.title);
  await historyRow.waitFor();
  const transfers = page
    .getByRole("button")
    .filter({ has: page.getByText("Перевод", { exact: true }) });
  assert.equal(await transfers.count(), 1);
  const usd = page.getByRole("button", { name: /^USD\b/ });
  assert.equal((await usd.locator("strong").last().innerText()).trim(), "5");
  const precise = page.getByRole("button", { name: /^T18\b/ });
  assert.equal(
    (await precise.locator("strong").last().innerText()).trim(),
    localTiny,
  );
  assert.deepEqual(confirms, [quoted.data.id]);
  assert.deepEqual(errors, []);
  console.log(
    "PASS Host settings on desktop/mobile, both wallet modes at both widths, exact 18-digit quote and persisted receipt, USD rejected before confirmation with RUB-only reason",
  );
} catch (error) {
  await page
    .screenshot({ path: out + "/precision-diagnostic.png", timeout: 10000 })
    .catch(() => {});
  console.log(
    "Visible controls",
    await page
      .locator("h1,h2,h3,button,[role=alert]")
      .allTextContents()
      .then((rows) => rows.slice(0, 35))
      .catch(() => []),
  );
  throw error;
} finally {
  await browser.close();
}
