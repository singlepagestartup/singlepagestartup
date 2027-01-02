/**
 * BDD Scenario: пополнение личного кошелька в RUB или USD и письмо администратору.
 *
 * Given: в магазине есть предложение пополнения в выбранной валюте. У покупателя
 * есть два рублёвых кошелька, у администратора — email. Запоминаем баланс.
 * When:
 * 1. Находим валюту по названию в настройках, добавляем и убираем её без сохранения.
 *    Переходим к пополнению из списка счетов или с баланса. Вводим сумму в RUB.
 * 2. Проверяем выбранное предложение банка и ошибку суммы. Добавляем товар
 *    в корзину. Для пополнения в долларах меняем валюту в корзине.
 *    Проверяем валюту и сумму перед оплатой.
 * 3. Из списка выбираем счёт вручную, с баланса проверяем выбранный счёт.
 *    Выбираем Dummy, вводим email и комментарий, нажимаем «Перейти к оплате».
 * Then:
 * 4. В заказах видим один новый заказ с этим товаром и суммой.
 * 5. На выбранном кошельке баланс вырос на эту сумму. В истории одно пополнение.
 *    Открываем транзакцию из истории, сверяем сумму и ID, проверяем ширину на телефоне и компьютере.
 *    Второй кошелёк сохраняет баланс и не показывает чужую транзакцию.
 * 6. В локальном приёмнике SES есть письмо именно для администратора.
 *    Открываем его HTML в Chromium и сверяем заказ, сумму, товар, комментарий
 *    и ссылку на админку. Проверяем также ширину экрана телефона.
 */
import { test, expect } from "bun:test";
import { randomInt, randomUUID } from "node:crypto";
import { choose, launchBrowser, newContext } from "./browser-chromium.mjs";
import { createDepositFixture } from "./wallet-deposit-fixture";
import { startBrowserServers } from "./browser-servers";
import { expectPageLandmark } from "./authentication/session.mjs";

const currency = process.env.DEPOSIT_TEST_CURRENCY ?? "RUB";
if (currency !== "USD" && currency !== "RUB") throw new Error("Use USD or RUB");
async function checkWalletLayout(page, name) {
  const viewport = page.viewportSize();
  for (const width of [390, 1440, 1500]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);
    if (process.env.SPS_BROWSER_OUTPUT)
      await page.screenshot({
        path:
          process.env.SPS_BROWSER_OUTPUT + "/" + name + "-" + width + ".png",
        fullPage: true,
      });
  }
  await page.setViewportSize(viewport);
}

async function checkCurrencyPicker(page) {
  await page
    .getByRole("link", { name: "Настройки счёта", exact: true })
    .click();
  const field = page.getByRole("group", { name: "Валюты счёта" });
  await field.getByRole("button", { name: "Выбрать валюты" }).click();
  const search = page.getByRole("combobox", {
    name: "Поиск по коду или названию",
  });
  await search.fill("unknown-currency-name");
  await page.getByText("Ничего не найдено.", { exact: true }).waitFor();
  await search.fill("united states");
  const dollar = page.getByRole("option", {
    name: /^USD · United States Dollar/i,
  });
  await dollar.click();
  expect(await dollar.getAttribute("aria-checked")).toBe("true");
  await search.fill("rub");
  const ruble = page.getByRole("option", { name: /^RUB ·/ });
  await ruble.waitFor();
  expect(await ruble.getAttribute("aria-checked")).toBe("true");
  await checkWalletLayout(page, "currency-picker");
  await search.press("Escape");
  await search.waitFor({ state: "hidden" });
  await field.getByRole("button", { name: /^Убрать «USD/ }).click();
  expect(
    await field.getByRole("button", { name: /^Убрать «USD/ }).count(),
  ).toBe(0);
  expect(
    await field.getByRole("button", { name: /^Убрать «RUB/ }).count(),
  ).toBe(1);
  await page.getByRole("link", { name: "Баланс", exact: true }).click();
}

async function balance(page, code = "RUB") {
  const line = page
    .getByRole("region", { name: "Остаток счёта" })
    .getByText(new RegExp("^На счёте .+ " + code + " · В резерве"));
  const text = await line.innerText();
  const amount = text.match(new RegExp("На счёте (.+?) " + code))[1];
  return Math.round(Number(amount.replace(/\s/g, "").replace(",", ".")) * 100);
}

async function checkLetter(
  browser,
  message,
  { orderId, comment, price, product, host },
) {
  const email = await browser.newPage({
    javaScriptEnabled: false,
    viewport: { width: 800, height: 900 },
  });
  await email.route("**/*", (route) => route.abort());
  await email.setContent(message.html);
  await email
    .getByRole("heading", { name: "Статус заказа изменился", exact: true })
    .waitFor({ timeout: 4000 });
  for (const name of ["Позиции заказа", "Комментарий к заказу"]) {
    expect(
      await email.getByRole("heading", { name, exact: true }).isVisible(),
    ).toBe(true);
  }
  const body = await email.locator("body").innerText();
  expect(body).toContain("Ожидает подтверждения");
  expect(body).toContain(comment);
  expect(body).toContain(product);
  expect(body).toMatch(price);
  const link = email.getByRole("link", { name: "Открыть заказы в админке" });
  const url = new URL(await link.getAttribute("href"));
  expect(url.origin).toBe(host);
  expect(url.pathname).toBe("/ru/admin/ecommerce/order");
  expect(body).toContain(orderId);
  for (const width of [800, 375]) {
    await email.setViewportSize({ width, height: 900 });
    expect(
      await email.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    if (process.env.SPS_BROWSER_OUTPUT)
      await email.screenshot({
        path: process.env.SPS_BROWSER_OUTPUT + "/admin-" + width + ".png",
        fullPage: true,
      });
  }
}

test("Dummy зачисляет точную сумму и отправляет администратору письмо по созданному заказу", async () => {
  const { host, api, messages, stop } = await startBrowserServers();
  let fixture, browser, page;
  try {
    fixture = await createDepositFixture();
    browser = await launchBrowser();
    const context = await newContext(browser, { host, api });
    await context.addCookies([
      { name: "rbac.subject.jwt", value: fixture.buyerJwt, url: host },
    ]);
    page = await context.newPage();
    page.setDefaultTimeout(60000);
    const visit = (url) =>
      page.goto(url, { waitUntil: "domcontentloaded", timeout: 120000 });
    const cents =
      randomInt(100, 300) * 100 + randomInt(1, 10) * 10 + randomInt(1, 10);
    const deposit = (cents / 100).toFixed(2);
    const amount = "(?<![\\d,.])" + deposit.replace(".", "[.,]");
    const rubPrice = new RegExp(amount + "\\s*(?:₽|RUB)");
    const price =
      currency === "RUB"
        ? rubPrice
        : new RegExp(amount + "0{0,6}\\s*(?:\\$|USD)");
    const comment = "Пополнение BDD & " + randomUUID().slice(0, 8);
    const product = fixture.productTitle;
    const wallet =
      host + "/ru/rbac/subjects/billing-module/wallets/" + fixture.walletId;
    console.log("Проверяем пополнение", deposit, currency);
    const otherWallet =
      host +
      "/ru/rbac/subjects/billing-module/wallets/" +
      fixture.otherWalletId;
    await visit(otherWallet);
    const untouched = await balance(page);
    await page.getByRole("link", { name: "Личные счета", exact: true }).click();
    const list = page.getByRole("region", { name: "Список счетов" });
    await page
      .getByRole("heading", { level: 1, name: "Личные счета", exact: true })
      .waitFor();
    const rows = list.getByRole("table", { name: "Список счетов" });
    await rows.getByRole("columnheader", { name: "Доступно" }).waitFor();
    const walletLink = rows.getByRole("link", { name: fixture.walletTitle });
    await walletLink.waitFor();
    await checkWalletLayout(page, "wallet-list");
    if (currency === "RUB") {
      await page
        .getByRole("button", { name: "Создать счёт", exact: true })
        .click();
      const dialog = page.getByRole("dialog", { name: "Создать счёт" });
      await dialog.getByRole("button", { name: "Выбрать валюты" }).click();
      const search = page.getByRole("combobox", {
        name: "Поиск по коду или названию",
      });
      await search.fill("usd");
      await page.getByRole("option", { name: /^USD ·/ }).click();
      await search.press("Escape");
      await search.waitFor({ state: "hidden" });
      expect(
        await dialog.getByRole("button", { name: /^Убрать «USD/ }).count(),
      ).toBe(0);
      await dialog
        .getByRole("button", { name: "Закрыть", exact: true })
        .click();
      await dialog.waitFor({ state: "hidden" });
    }
    await walletLink.click();
    await page.waitForURL(wallet);
    const before = await balance(page);
    await checkCurrencyPicker(page);
    await page.waitForURL(wallet);
    await page.getByRole("link", { name: "Пополнить", exact: true }).waitFor();
    await checkWalletLayout(page, "personal-balance");
    if (currency === "RUB") {
      await page
        .getByRole("link", { name: "Личные счета", exact: true })
        .click();
      await list.waitFor();
    }
    await page.getByRole("link", { name: "Пополнить", exact: true }).click();
    const query =
      currency === "USD" ? "?depositWalletId=" + fixture.walletId : "";
    await page.waitForURL(host + "/ru/ecommerce" + query + "#wallet-plans");
    const catalog = page.locator(
      '[data-module="rbac"][data-variant="subject-me-ecommerce-module-deposit-find"]',
    );
    await catalog
      .getByRole("heading", { level: 1, name: "Пополнить счёт", exact: true })
      .waitFor();
    await catalog.getByRole("region", { name: "Предложения банков" }).waitFor();
    const choice = catalog.getByRole("radio", { name: product, exact: true });
    if (await choice.count()) await choice.check();
    const form = catalog
      .locator("form")
      .filter({ has: page.getByRole("textbox", { name: /^Сумма/ }) });
    const amountInput = form.getByRole("textbox", { name: /^Сумма/ });
    await amountInput.waitFor();
    const bounds = await amountInput.boundingBox();
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(
      page.viewportSize().height,
    );
    const offerDetails = catalog
      .locator("details")
      .filter({ has: page.getByText("О предложении банка", { exact: true }) });
    const disclosure = offerDetails.locator("summary").first();
    await disclosure.click();
    await offerDetails
      .getByRole("link", { name: product, exact: true })
      .waitFor();
    await disclosure.click();
    await choose(page, form, "Валюта", "RUB");
    const input = form.getByRole("textbox", {
      name: "Сумма, ₽",
      exact: true,
    });
    const addToCart = form.getByRole("button", { name: "Добавить в корзину" });
    await input.fill("100.255");
    await form
      .getByRole("alert")
      .filter({ hasText: "Введите сумму больше нуля" })
      .waitFor();
    expect(await input.getAttribute("aria-invalid")).toBe("true");
    expect(await addToCart.isDisabled()).toBe(true);
    await input.fill(deposit);
    await input.blur();
    await choose(page, form, "Магазин", fixture.storeTitle);
    await form.getByLabel("Расчёт").getByText(rubPrice).first().waitFor();
    await checkWalletLayout(page, "deposit-form");
    await addToCart.click();
    const cart = page.getByRole("dialog", { name: "Корзина" });
    if (!(await cart.isVisible()))
      await page.getByRole("button", { name: "Открыть корзину" }).click();
    await cart.getByText(product, { exact: true }).first().waitFor();
    await cart.getByText(rubPrice).first().waitFor();
    const receiver = "Счёт для зачисления";
    const selected = fixture.walletTitle + " ·· " + fixture.walletId.slice(-4);
    const receivingAccount = cart.getByRole("combobox", { name: receiver });
    if (currency === "RUB") {
      expect(await receivingAccount.innerText()).toContain("Выберите счёт");
      await choose(page, cart, receiver, selected);
    } else {
      expect(await receivingAccount.innerText()).toContain(selected);
    }
    if (currency === "USD") {
      await choose(page, cart, "Валюта", "USD");
      await cart
        .getByRole("textbox", { name: "Сумма, $", exact: true })
        .waitFor();
      await cart.getByText(price).first().waitFor();
    }
    await choose(page, cart, "Способ оплаты", "Тестовая оплата (dummy)");
    await cart
      .getByText("Зачислим " + currency + " после подтверждения платежа.")
      .waitFor();
    expect(
      await cart.getByRole("combobox", { name: receiver }).innerText(),
    ).toContain(selected);
    await cart.getByLabel("Email для чека").fill(fixture.buyerEmail);
    await cart.getByText("Добавить комментарий", { exact: true }).click();
    await cart.getByLabel("Комментарий к заказу").fill(comment);
    await cart.getByRole("button", { name: "Перейти к оплате" }).click();
    await cart
      .getByText("Тестовый платёж подтверждён.")
      .waitFor({ timeout: 90000 });
    const target = await cart
      .getByRole("link", { name: "Проверить баланс" })
      .getAttribute("href");
    expect(new URL(target, host).href).toBe(wallet);
    await cart.getByRole("link", { name: "Проверить заказ" }).click();
    const order = page
      .getByRole("article")
      .filter({ has: page.getByRole("link", { name: /Заказ №/ }) });
    const link = order.getByRole("link", { name: /Заказ №/ });
    const orderId = (await link.getAttribute("href")).split("/").at(-1);
    expect(await order.count()).toBe(1);
    expect(await order.innerText()).toContain(product);
    expect(await order.innerText()).toMatch(price);
    await visit(wallet);
    if (currency === "USD") {
      const region = page.getByRole("region", { name: "Остаток счёта" });
      await region.getByRole("button", { name: /^USD/ }).click();
      expect(await balance(page, "USD")).toBe(cents);
      await region.getByRole("button", { name: /^RUB/ }).click();
      expect(await balance(page)).toBe(before);
    } else expect(await balance(page)).toBe(before + cents);
    await page.getByRole("link", { name: "Транзакции", exact: true }).click();
    const movement = page.getByRole("link", { name: /^Пополнение счёта / });
    await movement.waitFor();
    expect(await movement.count()).toBe(1);
    expect(await movement.innerText()).toMatch(price);
    await page
      .getByRole("heading", { name: fixture.walletTitle, exact: true })
      .waitFor();
    const receiptUrl = new URL(await movement.getAttribute("href"), host);
    expect(receiptUrl.href.startsWith(wallet + "/transactions/")).toBe(true);
    await movement.click();
    await page.waitForURL(receiptUrl.href);
    const receipt = page.getByText(receiptUrl.pathname.split("/").at(-1), {
      exact: true,
    });
    await receipt.waitFor();
    const details = page.getByRole("table", { name: "Пополнение счёта" });
    await details.waitFor();
    expect(await details.innerText()).toMatch(price);
    await checkWalletLayout(page, "transaction");
    await page.reload({ waitUntil: "domcontentloaded" });
    await receipt.waitFor();
    await visit(receiptUrl.href.replace(wallet, otherWallet));
    await page.getByText("Транзакция недоступна.").waitFor();
    expect(await receipt.count()).toBe(0);
    await visit(otherWallet);
    expect(await balance(page)).toBe(untouched);
    const admin = messages.filter((m) => m.to === fixture.adminEmail);
    expect(admin).toHaveLength(1);
    expect(messages.filter((m) => m.to === fixture.buyerEmail)).toHaveLength(1);
    expect(admin[0].subject).toBe("Статус заказа изменился");
    if (process.env.SPS_BROWSER_OUTPUT)
      await Bun.write(
        process.env.SPS_BROWSER_OUTPUT + "/message.html",
        admin[0].html,
      );
    await checkLetter(browser, admin[0], {
      orderId,
      comment,
      price,
      product,
      host,
    });
    const adminContext = await newContext(browser, { host, api });
    try {
      await adminContext.addCookies([
        { name: "rbac.subject.jwt", value: fixture.adminJwt, url: host },
      ]);
      const adminPage = await adminContext.newPage();
      const response = await adminPage.goto("/ru/admin/ecommerce/order", {
        waitUntil: "domcontentloaded",
        timeout: 120000,
      });
      expect(response.ok()).toBe(true);
      await expectPageLandmark(adminPage);
      expect(await adminPage.getByRole("main").count()).toBe(1);
    } finally {
      await adminContext.close();
    }
  } catch (error) {
    if (page && process.env.SPS_BROWSER_OUTPUT)
      await Bun.write(
        process.env.SPS_BROWSER_OUTPUT + "/failure.txt",
        await page.locator("body").ariaSnapshot(),
      );
    throw error;
  } finally {
    try {
      await browser?.close();
    } finally {
      try {
        await fixture?.cleanup();
      } finally {
        await stop();
      }
    }
  }
}, 360000);
