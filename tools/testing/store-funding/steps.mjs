import { expect } from "bun:test";
import { choose } from "../browser-chromium.mjs";
import { button, link, visit } from "../authentication/session.mjs";

const walletPath = "/ru/rbac/subjects/billing-module/wallets";
const depositProduct = /^Пополнение счёта в рублях(?: и долларах)?$/;

// RUB ledger amounts use kopecks, while USD work accounting has eight decimals.
const precision = { RUB: 2, USD: 8 };

function money(units, currency = "RUB") {
  expect(Number.isSafeInteger(units)).toBe(true);
  const digits = precision[currency];
  const scale = 10 ** digits;
  const absolute = Math.abs(units);
  const whole = Math.floor(absolute / scale);
  const fraction = String(absolute % scale).padStart(digits, "0");
  return `${units < 0 ? "-" : ""}${whole}.${fraction}`;
}

function minorUnits(text, currency = "RUB") {
  const amount = text.replace(/\s/g, "").replace(",", ".");
  const digits = precision[currency];
  const match = new RegExp(`^(-?)(\\d+)(?:\\.(\\d{1,${digits}}))?$`).exec(
    amount,
  );
  expect(match).toBeTruthy();
  const units =
    Number(match[2]) * 10 ** digits +
    Number((match[3] ?? "").padEnd(digits, "0"));
  expect(Number.isSafeInteger(units)).toBe(true);
  return match[1] ? -units : units;
}

function priceInMinorUnits(text, currency = "RUB") {
  const suffix = currency === "RUB" ? /\s*(?:₽|RUB)$/ : /\s*USD$/;
  expect(text).toMatch(suffix);
  return minorUnits(text.replace(suffix, ""), currency);
}

function pricePattern(cents) {
  const [whole, fraction] = money(cents).split(".");
  const grouped = Number(whole).toLocaleString("ru-RU").replace(/\s/g, "\\s");
  const decimal =
    fraction === "00"
      ? "(?:[.,]0{1,2})?"
      : fraction.endsWith("0")
        ? `[.,]${fraction[0]}0?`
        : `[.,]${fraction}`;
  return new RegExp(`^${grouped}${decimal}\\s*(?:₽|RUB)$`);
}

async function movementAmount(movement, currency = "RUB") {
  const lines = movement.getByText(
    new RegExp(
      `^-?[\\d\\s]+(?:[.,]\\d{1,${precision[currency]}})? ${currency}$`,
    ),
  );
  await lines.first().waitFor();
  const amounts = await lines.allTextContents();
  return amounts.reduce(
    (total, text) => total + priceInMinorUnits(text, currency),
    0,
  );
}

function walletUrl(walletId) {
  return `${walletPath}/${walletId}`;
}

async function selectWallet(page, title) {
  await page.getByRole("heading", { name: title, exact: true }).waitFor();
  return page.getByRole("region", { name: "Остаток счёта" });
}

async function selectCurrency(page, currency) {
  const balance = page.getByRole("region", { name: "Остаток счёта" });
  await balance.waitFor();
  const caption = balance.getByText(
    new RegExp("^На счёте .+ " + currency + " · В резерве"),
  );
  if (!(await caption.isVisible())) {
    await page
      .getByRole("button", { name: new RegExp(`^${currency} `) })
      .click();
  }
  await caption.waitFor();
  return balance;
}

async function readBalance(scope, currency = "RUB") {
  const balancePattern = new RegExp(
    `^На счёте (.+?) ${currency} · В резерве (.+?) ${currency}$`,
  );
  const balance = scope.getByText(balancePattern);
  await balance.waitFor();
  const text = await balance.innerText();
  const match = balancePattern.exec(text);
  expect(match).toBeTruthy();
  return minorUnits(match[1], currency);
}

async function connectBank(page, title, bank) {
  await page.getByRole("heading", { name: title, exact: true }).waitFor();
  if (!new URL(page.url()).pathname.endsWith("/settings")) {
    await link(page, "Настройки счёта").click();
  }
  const servicing = page.getByRole("combobox", {
    name: "Обслуживающий банк",
    exact: true,
  });
  await servicing.waitFor();
  await choose(page, page, "Обслуживающий банк", bank);
  await button(page, "Подключить банк").click();
  await button(page, "Сменить банк").waitFor();
  expect(await servicing.innerText()).toContain(bank);
}

export async function openStoreCashDesk(
  page,
  { storeSlug, storeTitle, bank, currency = "RUB" },
) {
  await visit(page, "/ru/crm/workspace");
  await link(page, storeTitle).click();
  const nav = page.getByRole("navigation", { name: "Разделы магазина" });
  const accounts = link(nav, "Счета");
  const listUrl = await accounts.getAttribute("href");
  expect(listUrl).toMatch(
    /^\/ru\/rbac\/subjects\/ecommerce-module\/stores\/[^/]+\/billing-module\/wallets$/,
  );
  await accounts.click();
  await page.waitForURL(listUrl);
  await button(page, "Создать счёт").click();
  const dialog = page.getByRole("dialog", { name: "Создать счёт" });
  await choose(page, dialog, "Валюта платежей", currency);
  await button(dialog, "Создать счёт").click();
  await dialog.waitFor({ state: "hidden" });
  await page.getByRole("status").filter({ hasText: "Счёт создан." }).waitFor();

  const account = page
    .getByRole("link", { name: "Счёт компании" })
    .filter({ hasText: currency });
  const accountUrl = await account.getAttribute("href");
  const walletId = accountUrl.split("/").at(-1);
  expect(walletId).toBeTruthy();
  expect(accountUrl).toBe(listUrl + "/" + walletId);
  await account.click();
  await page.waitForURL(accountUrl);
  const title = "Счёт компании";
  expect(
    await readBalance(await selectCurrency(page, currency), currency),
  ).toBe(0);
  await connectBank(page, title, bank);
  await link(page, "Баланс").click();
  await link(page, "Перевести").waitFor();
  expect(
    await readBalance(await selectCurrency(page, currency), currency),
  ).toBe(0);
  return { storeSlug, storeTitle, walletId, accountUrl, bank, currency };
}

export async function readStoreCashDeskBalance(
  page,
  { accountUrl, storeTitle, currency = "RUB" },
) {
  await visit(page, accountUrl);
  await page
    .getByRole("heading", { level: 1, name: storeTitle, exact: true })
    .waitFor();
  return readBalance(await selectCurrency(page, currency), currency);
}

export async function readPersonalWalletBalance(
  page,
  { title, walletId },
  currency = "RUB",
) {
  await visit(page, walletUrl(walletId));
  await selectWallet(page, title);
  return readBalance(await selectCurrency(page, currency), currency);
}

export async function readOrderDebits(page) {
  await link(page, "Транзакции").click();
  const payments = page.getByRole("link", { name: /^Оплата заказа / });
  await payments.first().waitFor();
  return Promise.all((await payments.all()).map((row) => movementAmount(row)));
}

async function openPersonalWallet(page, title, bank, currencies) {
  await visit(page, walletPath);
  await button(page, "Создать счёт").click();
  const dialog = page.getByRole("dialog", { name: "Создать счёт" });
  await dialog.getByRole("textbox", { name: "Название счёта" }).fill(title);
  await button(dialog, "Выбрать валюты").click();
  const search = page.getByRole("combobox", {
    name: "Поиск по коду или названию",
  });
  for (const currency of ["RUB", "USD"]) {
    await search.fill(currency);
    const option = page.getByRole("option", {
      name: new RegExp("^" + currency + "(?: · |$)"),
    });
    await option.waitFor();
    if (
      ((await option.getAttribute("aria-checked")) === "true") !==
      currencies.includes(currency)
    )
      await option.click();
  }
  await search.press("Escape");
  await search.waitFor({ state: "hidden" });
  const [created] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        /^\/api\/rbac\/subjects\/[^/]+\/billing-module\/wallets$/.test(
          new URL(response.url()).pathname,
        ),
    ),
    button(dialog, "Создать счёт").click(),
  ]);
  expect(created.ok()).toBe(true);
  const { data } = await created.json();
  expect(data.id).toMatch(/^[a-f0-9-]{36}$/i);
  await page.waitForURL(walletUrl(data.id) + "/settings");
  await connectBank(page, title, bank);
  const walletId = data.id;
  await page.getByText(walletId, { exact: true }).waitFor();
  await link(page, "Баланс").click();
  await selectWallet(page, title);
  return { title, bank, walletId };
}

export async function submitDeposit(
  page,
  { title, bank, walletId },
  email,
  cents,
) {
  await visit(page, "/ru/ecommerce");
  await page.waitForURL("**/ru/ecommerce");
  const card = page
    .getByRole("article")
    .filter({ has: link(page, depositProduct) });
  await choose(page, card, "Валюта", "RUB");
  const input = card.getByRole("textbox", { name: "Сумма, ₽" });
  await input.fill(money(cents));
  await input.blur();
  await choose(page, card, "Магазин", bank);
  const quote = card
    .getByRole("region", { name: "Расчёт" })
    .getByRole("definition")
    .last();
  await quote.filter({ hasText: pricePattern(cents) }).waitFor();
  expect(priceInMinorUnits(await quote.innerText())).toBe(cents);
  await button(card, "Добавить в корзину").click();
  const cart = page.getByRole("dialog", { name: "Корзина" });
  if (!(await cart.isVisible())) await button(page, "Открыть корзину").click();
  const item = cart
    .getByRole("article")
    .filter({ has: link(page, depositProduct) });
  await item.waitFor();
  expect(await cart.getByRole("article").count()).toBe(1);
  const cartQuote = cart
    .getByRole("region", { name: "Расчёт" })
    .getByRole("definition")
    .last();
  await cartQuote.filter({ hasText: pricePattern(cents) }).waitFor();
  expect(priceInMinorUnits(await cartQuote.innerText())).toBe(cents);
  await choose(
    page,
    cart,
    "Счёт для зачисления",
    title + " ·· " + walletId.slice(-4),
  );
  await choose(page, cart, "Способ оплаты", "Тестовая оплата (dummy)");
  await cart.getByLabel("Email для чека").fill(email);
  await button(cart, "Перейти к оплате").click();
  await cart
    .getByText("Тестовый платёж подтверждён.", { exact: true })
    .waitFor({ timeout: 90000 });
  const balanceLink = link(cart, "Проверить баланс");
  const target = new URL(await balanceLink.getAttribute("href"), page.url());
  expect(target.pathname + target.search).toBe(walletUrl(walletId));
  await balanceLink.click();
  await page.waitForURL(walletUrl(walletId));
}

export async function readRegistrationWallet(page, bank) {
  const title = "Основной счёт";
  await visit(page, walletPath);
  const primary = page
    .getByRole("main")
    .getByRole("link")
    .filter({ hasText: title });
  await primary.filter({ hasText: bank }).waitFor();
  expect(await primary.count()).toBe(1);
  await primary.click();
  await selectWallet(page, title);
  const walletId = new URL(page.url()).pathname.split("/").at(-1);
  expect(walletId).toMatch(/^[a-f0-9-]{36}$/i);
  const usd = await readBalance(await selectCurrency(page, "USD"), "USD");
  const rub = await readBalance(await selectCurrency(page, "RUB"));
  return { title, walletId, bank, usd, rub };
}

export async function fundPersonalWallet(
  page,
  { title, bank, email, cents, currencies = ["RUB"] },
) {
  const wallet = await openPersonalWallet(page, title, bank, currencies);
  return fundWallet(page, wallet, email, cents);
}

export async function fundRegistrationWallet(page, { bank, email, cents }) {
  const wallet = await readRegistrationWallet(page, bank);
  return fundWallet(page, wallet, email, cents);
}

async function fundWallet(page, wallet, email, cents) {
  expect(cents).toBeGreaterThan(0);
  const before = await readBalance(await selectCurrency(page, "RUB"));
  expect(before).toBe(0);
  await submitDeposit(page, wallet, email, cents);
  await selectWallet(page, wallet.title);
  const after = await readBalance(await selectCurrency(page, "RUB"));
  expect(after).toBe(before + cents);
  await link(page, "Транзакции").click();
  const movement = page.getByRole("link", { name: /^Пополнение счёта / });
  await movement.waitFor();
  expect(await movementAmount(movement)).toBe(cents);
  expect(await movement.count()).toBe(1);
  return { ...wallet, before, after };
}

async function quoteAmount(page, label, currency) {
  const row = page.getByText(label, { exact: true }).locator("..");
  const value = await row.getByRole("definition").innerText();
  return priceInMinorUnits(value, currency);
}

export async function fundStoreCashDesk(page, cashDesk, personalWallet, units) {
  expect(units).toBeGreaterThan(0);
  const currency = cashDesk.currency ?? "RUB";
  const sourceBefore = await readPersonalWalletBalance(
    page,
    personalWallet,
    currency,
  );
  const storeBefore = await readStoreCashDeskBalance(page, cashDesk);
  await visit(page, walletUrl(personalWallet.walletId));
  await selectCurrency(page, currency);
  await link(page, "Перевести").click();
  await page
    .getByRole("textbox", { name: "ID счёта получателя" })
    .fill(cashDesk.walletId);
  await page
    .getByRole("textbox", { name: /^(Сумма перевода|Получатель получит) · / })
    .fill(money(units, currency));
  await button(page, "Продолжить").click();
  await button(page, "Подтвердить перевод").waitFor();
  await page.getByText(cashDesk.walletId, { exact: true }).waitFor();
  const debit = await quoteAmount(page, "Итого к списанию", currency);
  const credit = await quoteAmount(page, "Получатель получит", currency);
  expect(credit).toBe(units);
  expect(debit).toBeGreaterThanOrEqual(credit);
  expect(debit).toBeLessThanOrEqual(sourceBefore);
  await button(page, "Подтвердить перевод").click();
  const result = page.getByRole("article", { name: "Перевод выполнен" });
  await result.getByRole("table", { name: "Детали операции" }).waitFor();
  const receiptId = await result.getAttribute("data-id");
  expect(receiptId).toMatch(/^[a-f0-9-]{36}$/i);
  await result.getByText(receiptId, { exact: true }).waitFor();
  await button(page, "Открыть транзакцию").click();
  await page.waitForURL(
    walletUrl(personalWallet.walletId) + "/transactions/" + receiptId,
  );
  await page.getByText(receiptId, { exact: true }).waitFor();
  await page.getByRole("table", { name: "Реквизиты операции" }).waitFor();
  await link(page, "Транзакции").click();
  const movement = page
    .getByRole("link", { name: /^Перевод / })
    .filter({ hasText: new RegExp(` ${currency}(?:\\s|$)`) });
  await movement.waitFor();
  expect(await movement.count()).toBe(1);
  expect(await movementAmount(movement, currency)).toBe(-debit);
  const sourceAfter = await readPersonalWalletBalance(
    page,
    personalWallet,
    currency,
  );
  const storeAfter = await readStoreCashDeskBalance(page, cashDesk);
  expect(sourceAfter).toBe(sourceBefore - debit);
  expect(storeAfter).toBe(storeBefore + credit);
  return { debit, credit, sourceAfter, storeAfter, receiptId };
}

export async function assignStoreWorkFunding(page, cashDesk) {
  expect(cashDesk.currency).toBe("USD");
  await visit(page, cashDesk.accountUrl + "/settings");
  await button(page, "Назначить для оплаты работ").click();
  await page
    .getByRole("status")
    .filter({ hasText: "Назначение сохранено." })
    .waitFor();
  await page.getByText("Оплата работ · USD", { exact: true }).waitFor();
}

export async function exchangeRubleToUSD(page, wallet, debitCents) {
  expect(debitCents).toBeGreaterThan(0);
  const usdBefore = await readPersonalWalletBalance(page, wallet, "USD");
  const rubBefore = await readBalance(await selectCurrency(page, "RUB"));
  expect(rubBefore).toBeGreaterThanOrEqual(debitCents);
  await link(page, "Обмен").click();
  await page
    .getByRole("heading", { name: "Обменять валюту", exact: true })
    .waitFor();
  const received = page.getByRole("textbox", {
    name: "Вы получаете, USD",
    exact: true,
  });
  if (!(await received.isVisible())) {
    await page
      .getByRole("combobox", { name: "Предложение банка", exact: true })
      .click();
    const offer = page.getByRole("option", { name: /(?:USD.*RUB|RUB.*USD)/ });
    await offer.first().click();
  }
  await received.waitFor();
  const given = page.getByRole("textbox", {
    name: "Вы отдаёте, RUB",
    exact: true,
  });
  await given.fill(money(debitCents));
  const confirm = button(page, "Подтвердить обмен");
  await page.getByText("Действует до", { exact: true }).waitFor();
  const credit = minorUnits(await received.inputValue(), "USD");
  expect(credit).toBeGreaterThan(0);
  await confirm.click();
  const result = page.getByRole("article", { name: "Обмен выполнен" });
  await result.getByRole("table", { name: "Детали операции" }).waitFor();
  const receiptId = await result.getAttribute("data-id");
  expect(receiptId).toMatch(/^[a-f0-9-]{36}$/i);
  await result.getByText(receiptId, { exact: true }).waitFor();
  const movement = page.getByRole("link", { name: /^Обмен / });
  await movement.waitFor();
  expect(await movementAmount(movement, "RUB")).toBe(-debitCents);
  expect(await movementAmount(movement, "USD")).toBe(credit);
  const rubAfter = await readPersonalWalletBalance(page, wallet, "RUB");
  const usdAfter = await readBalance(await selectCurrency(page, "USD"), "USD");
  expect(rubAfter).toBe(rubBefore - debitCents);
  expect(usdAfter).toBe(usdBefore + credit);
  return { debit: debitCents, credit, rubAfter, usdAfter, receiptId };
}
