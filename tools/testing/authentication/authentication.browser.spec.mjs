/**
 * BDD Suite: регистрация, вход и доступ к заказам в Chromium.
 *
 * Given: новый посетитель без cookies и открытый демомагазин.
 * When: посетитель пользуется корзиной и формами входа в Host.
 * Then: сохраняется его история, а другие посетители не получают её через API.
 */
import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { launchBrowser } from "../browser-chromium.mjs";
import { startBrowserServers } from "../browser-servers";
import { cleanVisitors } from "./cleanup";
import { createHelpPage } from "./page-landmarks-fixture";
import {
  button,
  confirmation,
  credentials,
  expectPageLandmark,
  visit,
  link,
  login,
  mismatch,
  openRecovery,
  register,
  session,
  submit,
  visitor,
} from "./session.mjs";
import { addItem, denied, openCart, pay } from "./orders.mjs";

let servers, browser;
const run = { started: new Date(), guests: new Set(), emails: new Set() };
const arrive = () => visitor(browser, servers, run);

beforeAll(async () => {
  servers = await startBrowserServers();
  browser = await launchBrowser();
}, 300000);

afterEach(async () => {
  for (const context of browser.contexts()) await context.close();
}, 30000);

afterAll(async () => {
  try {
    await browser?.close();
    if (run.guests.size) await cleanVisitors(run);
  } finally {
    await servers?.stop();
  }
}, 120000);

/**
 * BDD Scenario: восстановление доступа по письму.
 * Given: у пользователя есть пароль, а новый браузер ещё не авторизован.
 * When: он нажимает «Забыли пароль?», открывает ссылку с кодом и дважды вводит новый пароль.
 * Then: сохранение недоступно, пока пароли различаются. После сохранения подходит только новый пароль.
 */
test("Ссылка из письма позволяет сменить пароль и войти в прежний аккаунт", async () => {
  const account = credentials(run);
  const owner = await arrive();
  await register(owner.page, servers, account);
  const { page: loginPage } = await arrive();
  await link(loginPage, "Войти").click();
  await link(loginPage, "Забыли пароль?").click();
  await loginPage.waitForURL("**/email-and-password/forgot-password");
  await loginPage.getByLabel("Электронная почта").fill(account.email);
  const start = servers.messages.length;
  await submit(loginPage, "Отправить ссылку", "forgot-password", 201);
  await loginPage.getByText(/Если эта почта зарегистрирована/).waitFor();
  const page = await openRecovery(loginPage, servers, account.email, start);
  const next = { ...account, password: randomUUID() + "Aa3!" };
  await mismatch(page, next.password);
  expect(await button(page, "Сохранить пароль").isDisabled()).toBe(true);
  await confirmation(page).fill(next.password);
  await submit(page, "Сохранить пароль", "reset-password", 201);
  await page.getByText("Пароль обновлён. Можно войти.").waitFor();
  await link(page, "Вернуться ко входу").click();
  await login(page, account, true);
  await login(page, next);
  expect(await session(page, true)).toBe(owner.id);
}, 180000);

/**
 * BDD Scenario: корзина гостя сохраняется после регистрации.
 * Given: у гостя есть Subject и товар в корзине.
 * When: он вводит код из письма и исправляет несовпадающие пароли.
 * Then: после регистрации и входа из нового браузера у него тот же Subject, товар и сумма.
 */
test("Гость сохраняет корзину после регистрации и повторного входа", async () => {
  const account = credentials(run);
  const { page, id } = await arrive();
  const price = await addItem(page);
  await register(page, servers, account, { checkConfirmation: true });
  expect(await session(page, true)).toBe(id);
  await openCart(page, price);

  const returning = await arrive();
  expect(returning.id).not.toBe(id);
  await link(returning.page, "Войти").click();
  await login(returning.page, account);
  expect(await session(returning.page, true)).toBe(id);
  await openCart(returning.page, price);
}, 180000);

/**
 * BDD Scenario: доступ к оплаченному заказу.
 * Given: покупатель зарегистрировался и оплатил товар через Dummy.
 * When: он, новый гость и другой покупатель открывают одну ссылку.
 * Then: только владелец видит заказ и комментарий. API не раскрывает их остальным.
 */
test("Заказ доступен владельцу и закрыт для гостя и другого аккаунта", async () => {
  const account = credentials(run);
  const buyer = await arrive();
  await register(buyer.page, servers, account);
  expect(await session(buyer.page, true)).toBe(buyer.id);
  const price = await addItem(buyer.page);
  const order = await pay(buyer.page, buyer.id, account.email, price);

  const stranger = await arrive();
  expect(stranger.id).not.toBe(buyer.id);
  await denied(stranger, order);
  await register(stranger.page, servers, credentials(run));
  expect(await session(stranger.page, true)).toBe(stranger.id);
  await denied(stranger, order);
}, 240000);

/**
 * BDD Scenario: повторная регистрация с тем же email.
 * Given: адрес уже подтверждён первым покупателем.
 * When: другой гость вводит новый код с этой почты и другой пароль.
 * Then: форма предлагает восстановление, гость остаётся гостем, исходный вход работает.
 */
test("Один адрес нельзя зарегистрировать на два аккаунта", async () => {
  const account = credentials(run);
  const owner = await arrive();
  const nextSend = await register(owner.page, servers, account);
  const stranger = await arrive();
  // Respect the same resend limit the user sees, without resetting it in storage.
  await Bun.sleep(Math.max(0, nextSend - Date.now()));
  await register(
    stranger.page,
    servers,
    { ...account, password: randomUUID() },
    { duplicate: true },
  );
  expect(await session(stranger.page, false)).toBe(stranger.id);
  await link(stranger.page, "Войти").click();
  await login(stranger.page, account);
  expect(await session(stranger.page, true)).toBe(owner.id);
}, 200000);

/**
 * Given: a Page uses the ordinary Layout and the account uses domain Widgets.
 * When: the visitor opens the localized homepage, signs up, opens settings and wallets.
 * Then: the full page owns one primary landmark in each responsive state.
 */
test("Одна основная область на локализованных страницах и в кабинете", async () => {
  const { page, id } = await arrive();
  for (const [locale, width] of [
    ["ru", 390],
    ["en", 1440],
  ]) {
    await page.setViewportSize({ width, height: 900 });
    await visit(page, `/${locale}`);
    await expectPageLandmark(page);
  }
  const help = await createHelpPage();
  try {
    await visit(page, help.path);
    await page
      .getByRole("main")
      .locator('section[data-variant="content-help-default"]')
      .getByRole("heading", { name: "Тестовая справка" })
      .waitFor();
    await help.configureLayouts(true, true);
    const multiple = await page.goto(help.path, { waitUntil: "load" });
    expect(multiple.ok()).toBe(true);
    await page.waitForFunction(
      () => document.querySelectorAll("main").length === 2,
    );
    expect(await page.getByRole("main").count()).toBe(2);
    expect(
      await page.getByRole("heading", { name: "Тестовая справка" }).count(),
    ).toBe(2);
    await help.configureLayouts(false, false);
    const empty = await page.goto(help.path, { waitUntil: "load" });
    expect(empty.ok()).toBe(true);
    await page
      .locator(`[data-model="page"][data-id="${help.pageId}"]`)
      .waitFor({ state: "attached" });
    expect(await page.getByRole("main").count()).toBe(0);
    expect(
      await page.getByRole("heading", { name: "Тестовая справка" }).count(),
    ).toBe(0);
  } finally {
    await help.cleanup();
  }
  await visit(page, "/ru/ecommerce");
  await register(page, servers, credentials(run));
  expect(await session(page, true)).toBe(id);
  await visit(page, "/ru/rbac/subjects/settings");
  await visit(page, "/ru/rbac/subjects/wallets");
  const missing = await page.goto(`/ru/issue-481-missing-${randomUUID()}`, {
    waitUntil: "domcontentloaded",
    timeout: 120000,
  });
  expect(missing.status()).toBe(404);
  await expectPageLandmark(page);
}, 240000);
