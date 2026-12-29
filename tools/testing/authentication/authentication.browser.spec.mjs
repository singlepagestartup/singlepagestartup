/**
 * BDD Suite: регистрация, вход и доступ к заказам в Chromium.
 *
 * Given: новый посетитель без cookies и открытый демомагазин.
 * When: посетитель пользуется корзиной и формами входа в Host.
 * Then: сохраняется его история, а другие посетители не получают её через API.
 */
import { expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { browserVisitors } from "./visitors.mjs";
import { createHelpPage } from "./page-landmarks-fixture";
import {
  button,
  confirmation,
  expectPageLandmark,
  link,
  login,
  mismatch,
  openRecovery,
  session,
  submit,
  visit,
} from "./session.mjs";
import { addItem, checkCart, denied, pay } from "./orders.mjs";
import { register } from "./registration.mjs";
import { steps } from "./steps.mjs";
import { checkoutAfterLogin } from "./checkout.mjs";

const visitors = browserVisitors();
const { arrive } = visitors;

// Keep the form open in the original tab while checking this visitor's session.
async function checkGuestCart(page, id, selected) {
  const guest = await page.context().newPage();
  try {
    expect(await session(guest, false)).toBe(id);
    await checkCart(guest, selected);
  } finally {
    await guest.close();
  }
}

/**
 * BDD Scenario: корзина гостя сохраняется после регистрации.
 * Given: гость добавил в корзину пополнение счёта на 178,27 ₽.
 * When: он пытается зарегистрироваться без кода и затем вводит код из письма.
 * Then: без кода он остаётся гостем. После регистрации и повторного входа корзина и сумма сохранены.
 */
test("cart.after-sign-in · Гость сохраняет корзину после регистрации и повторного входа", async () => {
  const account = visitors.account();
  const { page, id } = await arrive();
  const selected = await addItem(page);
  await page.reload({ waitUntil: "domcontentloaded" });
  await steps.closeCart(await checkCart(page, selected));
  const { code } = await steps.requestRegistrationCode(
    page,
    visitors.servers,
    account.email,
  );
  expect(await steps.tryWithoutCode(page, account)).toBe(true);
  await checkGuestCart(page, id, selected);
  const mismatchWarning = await steps.tryMismatchedPasswords(
    page,
    account,
    code,
  );
  expect(mismatchWarning.trim()).not.toBe("");
  const accepted = await steps.sendRegistration(page, account, code);
  expect(accepted.status()).toBe(201);
  await steps.waitForAccount(page);
  expect(await session(page, true)).toBe(id);
  await checkCart(page, selected);

  const returning = await arrive();
  expect(returning.id).not.toBe(id);
  await checkoutAfterLogin(
    returning.page,
    account,
    { product: selected.product, currency: "RUB", total: selected.rub + " ₽" },
    steps,
  );
  expect(await session(returning.page, true)).toBe(id);
  await checkCart(returning.page, selected);
}, 180000);

/**
 * BDD Scenario: повторная отправка кода регистрации после ошибки.
 * Given: гость выбрал пополнение и получил письмо с кодом.
 * When: он ошибается в одной цифре, запрашивает новое письмо и вводит новый код.
 * Then: до подтверждения он остаётся гостем. После входа у него та же корзина.
 */
test("cart.retry-code · Ошибка в коде не оформляет аккаунт и не стирает корзину", async () => {
  const account = visitors.account();
  const { page, id } = await arrive();
  const selected = await addItem(page, "167.45");
  const { code } = await steps.requestRegistrationCode(
    page,
    visitors.servers,
    account.email,
  );
  const incorrect = (code[0] === "0" ? "1" : "0") + code.slice(1);
  const rejected = await steps.sendRegistration(page, account, incorrect);
  expect(rejected.status()).toBe(400);
  const refusal = await steps.readCodeRefusal(page);
  expect(refusal.message.trim()).not.toBe("");
  expect(refusal.canResubmit).toBe(false);
  await checkGuestCart(page, id, selected);

  const replacement = await steps.requestRegistrationCode(
    page,
    visitors.servers,
    account.email,
    { resend: true },
  );
  const accepted = await steps.sendRegistration(
    page,
    account,
    replacement.code,
  );
  expect(accepted.status()).toBe(201);
  await steps.waitForAccount(page);
  expect(await session(page, true)).toBe(id);
  await checkCart(page, selected);
}, 210000);

/**
 * BDD Scenario: восстановление доступа по письму.
 * Given: у пользователя есть пароль, а новый браузер ещё не авторизован.
 * When: он нажимает «Забыли пароль?», открывает ссылку с кодом и дважды вводит новый пароль.
 * Then: сохранение недоступно, пока пароли различаются. После сохранения подходит только новый пароль.
 */
test("Ссылка из письма позволяет сменить пароль и войти в прежний аккаунт", async () => {
  const account = visitors.account();
  const owner = await arrive();
  await register(owner.page, visitors.servers, account);
  const { page: loginPage } = await arrive();
  await link(loginPage, "Войти").click();
  await link(loginPage, "Забыли пароль?").click();
  await loginPage.waitForURL("**/email-and-password/forgot-password");
  await loginPage.getByLabel("Электронная почта").fill(account.email);
  const start = visitors.servers.messages.length;
  await submit(loginPage, "Отправить ссылку", "forgot-password", 201);
  await loginPage.getByText(/Если эта почта зарегистрирована/).waitFor();
  const page = await openRecovery(
    loginPage,
    visitors.servers,
    account.email,
    start,
  );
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
 * BDD Scenario: удаление последней позиции.
 * Given: гость добавил пополнение счёта.
 * When: он удаляет его из корзины и перезагружает страницу.
 * Then: корзина остаётся пустой.
 */
test("cart.remove · Удалённая позиция не возвращается после перезагрузки", async () => {
  const { page } = await arrive();
  const selected = await addItem(page);
  const cart = await steps.openCart(page);
  await steps.removeDeposit(cart, selected);
  expect(await steps.readEmptyCart(cart)).toBe(0);
  await page.reload({ waitUntil: "domcontentloaded" });
  expect(await steps.readEmptyCart(await steps.openCart(page))).toBe(0);
}, 120000);

/**
 * BDD Scenario: доступ к оплаченному заказу.
 * Given: покупатель зарегистрировался и оплатил товар через Dummy.
 * When: он, новый гость и другой покупатель открывают одну ссылку.
 * Then: только владелец видит заказ и комментарий, скачивает и открывает чек. API не раскрывает их остальным.
 */
test("order.owner-only · Заказ и чек доступны владельцу и закрыты для гостя и другого аккаунта", async () => {
  const account = visitors.account();
  const buyer = await arrive();
  await register(buyer.page, visitors.servers, account);
  expect(await session(buyer.page, true)).toBe(buyer.id);
  const selected = await addItem(buyer.page, "241.59");
  const order = await pay(buyer.page, buyer.id, account.email, selected);

  const stranger = await arrive();
  expect(stranger.id).not.toBe(buyer.id);
  await denied(stranger, order);
  await register(stranger.page, visitors.servers, visitors.account());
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
  const account = visitors.account();
  const owner = await arrive();
  const nextSend = await register(owner.page, visitors.servers, account);
  const stranger = await arrive();
  // Respect the same resend limit the user sees, without resetting it in storage.
  await Bun.sleep(Math.max(0, nextSend - Date.now()));
  await register(
    stranger.page,
    visitors.servers,
    { ...account, password: randomUUID() },
    { duplicate: true },
  );
  expect(await session(stranger.page, false)).toBe(stranger.id);
  await link(stranger.page, "Войти").click();
  await login(stranger.page, account);
  expect(await session(stranger.page, true)).toBe(owner.id);
}, 200000);

/**
 * BDD Scenario: вход из раздела чатов.
 * Given: у нового пользователя пока нет переписок. Он открывает чаты в другом браузере.
 * When: он выбирает вход в разделе чатов и вводит свои данные.
 * Then: приглашение войти сменяется списком чатов этого аккаунта.
 */
test("chat.sign-in · Гость входит в аккаунт и видит свой пустой список чатов", async () => {
  const account = visitors.account();
  const owner = await arrive();
  await register(owner.page, visitors.servers, account);
  const { page } = await arrive();
  await visit(page, "/ru/social/chats");
  const invitation = page
    .getByRole("status")
    .filter({ hasText: "Войдите, чтобы открыть чаты." });
  await invitation.waitFor();
  expect(await page.getByRole("navigation", { name: "Чаты" }).count()).toBe(0);
  await link(
    page.locator("section").filter({ has: invitation }),
    "Войти",
  ).click();
  await login(page, account);
  expect(await session(page, true)).toBe(owner.id);
  await visit(page, "/ru/social/chats");
  const chats = page.getByRole("navigation", { name: "Чаты" });
  await chats
    .getByRole("status")
    .filter({ hasText: "Чатов пока нет" })
    .waitFor();
  expect(await chats.getByRole("link").count()).toBe(0);
}, 180000);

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
  await register(page, visitors.servers, visitors.account());
  expect(await session(page, true)).toBe(id);
  await visit(page, "/ru/rbac/subjects/settings");
  await expectPageLandmark(page);
  await visit(page, "/ru/rbac/subjects/billing-module/wallets");
  await expectPageLandmark(page);
  const missing = await page.goto(`/ru/issue-481-missing-${randomUUID()}`, {
    waitUntil: "domcontentloaded",
    timeout: 120000,
  });
  expect(missing.status()).toBe(404);
  await expectPageLandmark(page);
}, 240000);
