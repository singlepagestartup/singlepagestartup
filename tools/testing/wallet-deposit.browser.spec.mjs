/**
 * BDD Scenario: пополнение рублёвого кошелька и письмо администратору.
 *
 * Given: в магазине есть товар «Пополнение счёта в рублях». У покупателя
 * есть два рублёвых кошелька, у администратора — email. Запоминаем баланс.
 * When:
 * 1. На странице пополнения вводим случайную сумму с копейками.
 * 2. Выбираем RUB и магазин, добавляем товар и сверяем его и сумму в корзине.
 * 3. Выбираем Dummy и кошелёк, вводим email и комментарий, нажимаем «Перейти к оплате».
 * Then:
 * 4. В заказах видим один новый заказ с этим товаром и суммой.
 * 5. На выбранном кошельке баланс вырос на эту сумму. В истории одно пополнение.
 *    Баланс второго кошелька не изменился.
 * 6. В локальном приёмнике SES есть письмо именно для администратора.
 *    Открываем его HTML в Chromium и сверяем заказ, сумму, товар, комментарий
 *    и ссылку на админку. Проверяем также ширину экрана телефона.
 */
import { test, expect } from "bun:test";
import { randomInt, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { createDepositFixture } from "./wallet-deposit-fixture";
import { startDepositServers } from "./wallet-deposit-servers";

const { chromium } = createRequire(
  process.env.SPS_PLAYWRIGHT_DIR + "/package.json",
)("playwright");

async function choose(page, scope, label, value) {
  const field = scope.getByRole("combobox", { name: label, exact: true });
  await field.waitFor();
  if (await field.isEnabled()) {
    await field.click();
    await page.getByRole("option", { name: value, exact: true }).click();
  }
  await field.getByText(value, { exact: true }).waitFor();
}

async function balance(page) {
  const line = page
    .getByRole("region", { name: "Остаток счёта" })
    .getByText(/^На счёте .+ RUB · В резерве/);
  const text = await line.innerText();
  const amount = text.match(/На счёте (.+?) RUB/)[1];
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
  const { host, api, messages, stop } = await startDepositServers();
  let fixture, browser, page;
  try {
    fixture = await createDepositFixture();
    browser = await chromium.launch({
      headless: process.env.SPS_HEADED !== "1",
    });
    const context = await browser.newContext({ locale: "ru-RU" });
    await context.addCookies([
      { name: "rbac.subject.jwt", value: fixture.buyerJwt, url: host },
    ]);
    page = await context.newPage();
    page.setDefaultTimeout(60000);
    const visit = (url) =>
      page.goto(url, { waitUntil: "domcontentloaded", timeout: 120000 });
    await page.route("**/*", (route) => {
      const target = new URL(route.request().url());
      return [host, api].includes(target.origin)
        ? route.continue()
        : route.abort();
    });
    const cents =
      randomInt(100, 300) * 100 + randomInt(1, 10) * 10 + randomInt(1, 10);
    const rub = (cents / 100).toFixed(2);
    const price = new RegExp(
      "(?<![\\d,.])" + rub.replace(".", "[.,]") + "\\s*(?:₽|RUB)",
    );
    const comment = "Пополнение BDD & " + randomUUID().slice(0, 8);
    const product = "Пополнение счёта в рублях";
    const wallet =
      host + "/ru/rbac/subjects/wallets?walletId=" + fixture.walletId;
    console.log("Проверяем пополнение", rub, "RUB");
    const otherWallet =
      host + "/ru/rbac/subjects/wallets?walletId=" + fixture.otherWalletId;
    await visit(otherWallet);
    const untouched = await balance(page);
    await visit(wallet);
    const before = await balance(page);
    await visit(host + "/ru/ecommerce");
    const card = page
      .getByRole("article")
      .filter({ has: page.getByRole("link", { name: product, exact: true }) });
    const input = card.getByRole("textbox", { name: "Сумма, ₽" });
    await input.fill(rub);
    await input.blur();
    await choose(page, card, "Валюта", "RUB");
    await choose(page, card, "Магазин", fixture.storeTitle);
    await card.getByLabel("Расчёт").getByText(price).first().waitFor();
    await card.getByRole("button", { name: "Добавить в корзину" }).click();
    const cart = page.getByRole("dialog", { name: "Корзина" });
    if (!(await cart.isVisible()))
      await page.getByRole("button", { name: "Открыть корзину" }).click();
    await cart.getByText(product, { exact: true }).first().waitFor();
    await cart.getByText(price).first().waitFor();
    await choose(page, cart, "Способ оплаты", "dummy");
    expect(
      await cart
        .getByRole("combobox", { name: "Кошелёк для зачисления RUB" })
        .isEnabled(),
    ).toBe(true);
    await choose(page, cart, "Кошелёк для зачисления RUB", fixture.walletTitle);
    await cart.getByLabel("Email для чека").fill(fixture.buyerEmail);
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
    expect(await balance(page)).toBe(before + cents);
    const movement = page.getByRole("button", { name: /^Пополнение счёта / });
    await movement.waitFor();
    expect(await movement.count()).toBe(1);
    expect(await movement.innerText()).toMatch(price);
    expect(
      await page
        .getByRole("combobox", { name: "Счёт", exact: true })
        .innerText(),
    ).toContain(fixture.walletTitle);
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
