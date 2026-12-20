import { expect } from "bun:test";
import { choose } from "../browser-chromium.mjs";
import { button, link, visit } from "../authentication/session.mjs";

const walletPath = "/ru/rbac/subjects/wallets";
const depositProduct = "Пополнение счёта в рублях";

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

function storePath(storeSlug) {
  return `/ru/ecommerce/stores/${encodeURIComponent(storeSlug)}/wallets`;
}

function walletUrl(walletId) {
  return `${walletPath}?${new URLSearchParams({ walletId })}`;
}

function accountSettings(page) {
  return page.getByText("Настройки счёта", { exact: true });
}

function storeAccount(page, storeTitle, currency = "RUB") {
  return page.getByRole("listitem").filter({
    has: page.getByRole("heading", {
      name: `${storeTitle} · ${currency}`,
      exact: true,
    }),
  });
}

async function selectWallet(page, title) {
  const selector = page.getByRole("combobox", { name: "Счёт", exact: true });
  await selector.getByText(title, { exact: true }).waitFor();
  return page.getByRole("region", { name: "Остаток счёта" });
}

async function selectCurrency(page, currency) {
  const balance = page.getByRole("region", { name: "Остаток счёта" });
  await balance.waitFor();
  const caption = balance.getByText(`Доступно · ${currency}`, { exact: true });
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
  const balance = await selectWallet(page, title);
  const settings = accountSettings(page);
  const details = settings.locator("..");
  if ((await details.getAttribute("open")) === null) await settings.click();
  const servicing = page.getByRole("combobox", {
    name: "Обслуживающий банк",
    exact: true,
  });
  await servicing.waitFor();
  await choose(page, page, "Обслуживающий банк", bank);
  await button(page, "Подключить банк").click();
  await button(page, "Отключить обслуживание").waitFor();
  await balance.getByText(bank, { exact: true }).waitFor();
}

export async function openStoreCashDesk(
  page,
  { storeSlug, storeTitle, bank, currency = "RUB" },
) {
  await visit(page, "/ru/crm/workspace");
  await link(page, storeTitle).click();
  const nav = page.getByRole("navigation", { name: "Разделы магазина" });
  await link(nav, "Счета").click();
  await page.waitForURL(storePath(storeSlug));
  await button(page, "Создать счёт").click();
  const dialog = page.getByRole("dialog", { name: "Создать счёт" });
  await choose(page, dialog, "Валюта выручки", currency);
  await button(dialog, "Создать счёт").click();
  await dialog.waitFor({ state: "hidden" });
  await page
    .getByRole("status")
    .filter({ hasText: "Счёт для выручки подключён." })
    .waitFor();

  const account = storeAccount(page, storeTitle, currency);
  await account
    .getByText(`Выручка магазина · ${currency}`, { exact: true })
    .waitFor();
  expect(await readBalance(account, currency)).toBe(0);
  const servicing = link(account, "Обслуживание счёта");
  const href = await servicing.getAttribute("href");
  const walletId = new URL(href, page.url()).searchParams.get("walletId");
  expect(walletId).toBeTruthy();
  await servicing.click();
  await page.waitForURL(walletUrl(walletId));
  await connectBank(page, `${storeTitle} · ${currency}`, bank);

  await visit(page, storePath(storeSlug));
  await account.getByText(bank, { exact: true }).waitFor();
  await link(account, `Пополнить в ${currency}`).waitFor();
  expect(await readBalance(account, currency)).toBe(0);
  return { storeSlug, storeTitle, walletId, bank, currency };
}

export async function readStoreCashDeskBalance(
  page,
  { storeSlug, storeTitle, currency = "RUB" },
) {
  await visit(page, storePath(storeSlug));
  const account = storeAccount(page, storeTitle, currency);
  await account
    .getByText(`Выручка магазина · ${currency}`, { exact: true })
    .waitFor();
  return readBalance(account, currency);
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
  const payments = page.getByRole("button", { name: /^Оплата заказа / });
  await payments.first().waitFor();
  return Promise.all((await payments.all()).map((row) => movementAmount(row)));
}

async function openPersonalWallet(page, title, bank, multi) {
  await visit(page, walletPath);
  const name = page.getByRole("textbox", { name: "Название счёта" });
  const settings = accountSettings(page);
  await name.or(settings).waitFor();
  if (await settings.isVisible()) {
    await settings.click();
    await button(page, "Открыть другой счёт").click();
  }
  await name.fill(title);
  if (multi) {
    await choose(page, page, "Режим счёта", "Несколько валют");
    for (const currency of ["RUB", "USD"]) {
      await page.getByRole("checkbox", { name: currency, exact: true }).check();
    }
  } else {
    await choose(page, page, "Режим счёта", "Одна валюта");
    await page.getByRole("radio", { name: "RUB", exact: true }).check();
  }
  await button(page, "Открыть счёт").click();
  await selectWallet(page, title);
  await connectBank(page, title, bank);
  const accountId = await page.getByText(/^Номер счёта · /).innerText();
  const walletId = accountId.split(" · ")[1];
  expect(walletId).toMatch(/^[a-f0-9-]{36}$/i);
  return { title, bank, walletId };
}

export async function submitDeposit(
  page,
  { title, bank, walletId },
  email,
  cents,
) {
  await link(page, "Пополнить в RUB").click();
  await page.waitForURL("**/ru/ecommerce");
  const card = page
    .getByRole("article")
    .filter({ has: link(page, depositProduct) });
  const input = card.getByRole("textbox", { name: "Сумма, ₽" });
  await input.fill(money(cents));
  await input.blur();
  await choose(page, card, "Валюта", "RUB");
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
  await choose(page, cart, "Способ оплаты", "dummy");
  await choose(page, cart, "Кошелёк для зачисления RUB", title);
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

export async function fundPersonalWallet(
  page,
  { title, bank, email, cents, multi = false },
) {
  expect(cents).toBeGreaterThan(0);
  const wallet = await openPersonalWallet(page, title, bank, multi);
  const before = await readBalance(await selectCurrency(page, "RUB"));
  expect(before).toBe(0);
  await submitDeposit(page, wallet, email, cents);
  await selectWallet(page, title);
  const after = await readBalance(await selectCurrency(page, "RUB"));
  expect(after).toBe(before + cents);
  const movement = page.getByRole("button", { name: /^Пополнение счёта / });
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
  const funding = link(
    storeAccount(page, cashDesk.storeTitle, currency),
    `Пополнить в ${currency}`,
  );
  const href = new URL(await funding.getAttribute("href"), page.url());
  expect(href.searchParams.get("recipientWalletId")).toBe(cashDesk.walletId);
  await funding.click();
  await page
    .getByRole("heading", { name: "Пополнить счёт магазина", exact: true })
    .waitFor();
  // The destination is preselected and cannot be changed in the funding form.
  const target = page.getByRole("textbox", {
    name: "Счёт магазина",
    exact: true,
  });
  expect(await target.inputValue()).toBe(
    `${cashDesk.storeTitle} · ${currency}`,
  );
  const sourceAmount = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: precision[currency],
  }).format(sourceBefore / 10 ** precision[currency]);
  const source = `${personalWallet.title} · ${sourceAmount} ${currency}`;
  await choose(page, page, "Списать со счёта", source);
  await choose(page, page, "Сумма операции", "Получить ровно");
  await page
    .getByRole("textbox", { name: `Сумма · ${currency}`, exact: true })
    .fill(money(units, currency));
  await button(page, "Получить котировку").click();
  await button(page, "Подтвердить").waitFor();
  const debit = await quoteAmount(page, "Спишется", currency);
  const credit = await quoteAmount(page, "Поступит", currency);
  expect(credit).toBe(units);
  expect(debit).toBeGreaterThanOrEqual(credit);
  expect(debit).toBeLessThanOrEqual(sourceBefore);
  await button(page, "Подтвердить").click();
  const receipt = page.getByRole("heading", { name: /^Квитанция № / });
  await receipt.waitFor();
  const receiptId = (await receipt.innerText()).split("№ ")[1];
  expect(receiptId).toBeTruthy();
  const movement = page
    .getByRole("button", { name: /^Перевод / })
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
  await visit(page, storePath(cashDesk.storeSlug));
  const settings = page.getByText("Счета для работы и банковских услуг", {
    exact: true,
  });
  await settings.click();
  const form = settings.locator("..").locator("form");
  await choose(page, form, "Назначение", "Оплата работ");
  await choose(page, form, "Счёт", `${cashDesk.storeTitle} · USD`);
  await choose(page, form, "Валюта", "USD");
  await button(form, "Назначить счёт").click();
  await page
    .getByRole("status")
    .filter({ hasText: "Назначение сохранено." })
    .waitFor();
  const account = storeAccount(page, cashDesk.storeTitle, "USD");
  await account.getByText("Оплата работ · USD", { exact: true }).waitFor();
}

export async function exchangeRubleToUSD(page, wallet, debitCents) {
  expect(debitCents).toBeGreaterThan(0);
  const usdBefore = await readPersonalWalletBalance(page, wallet, "USD");
  const rubBefore = await readBalance(await selectCurrency(page, "RUB"));
  expect(rubBefore).toBeGreaterThanOrEqual(debitCents);
  await button(page, "Обменять").click();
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
  const receipt = page.getByRole("heading", { name: /^Квитанция № / });
  await receipt.waitFor();
  const receiptId = (await receipt.innerText()).split("№ ")[1];
  expect(receiptId).toBeTruthy();
  const movement = page.getByRole("button", { name: /^Обмен / });
  await movement.waitFor();
  expect(await movementAmount(movement, "RUB")).toBe(-debitCents);
  expect(await movementAmount(movement, "USD")).toBe(credit);
  const rubAfter = await readPersonalWalletBalance(page, wallet, "RUB");
  const usdAfter = await readBalance(await selectCurrency(page, "USD"), "USD");
  expect(rubAfter).toBe(rubBefore - debitCents);
  expect(usdAfter).toBe(usdBefore + credit);
  return { debit: debitCents, credit, rubAfter, usdAfter, receiptId };
}
