import { choose } from "../browser-chromium.mjs";
import { expect } from "bun:test";
import { randomInt, randomUUID } from "node:crypto";
import { button, link, visit } from "./session.mjs";

const product = "Пополнение счёта в рублях";
const bank = "Демо-банк обложек";

export async function addItem(page) {
  const card = page.getByRole("article").filter({ has: link(page, product) });
  const rub = randomInt(110, 340) + ".27";
  const price = new RegExp(rub.replace(".", "[.,]") + "\\s*₽");
  const amount = card.getByRole("textbox", { name: "Сумма, ₽" });
  await amount.fill(rub);
  await amount.blur();
  await card.getByLabel("Расчёт").getByText(price).first().waitFor();
  await button(card, "Добавить в корзину").click();
  await openCart(page, price);
  await button(page, "Закрыть корзину").click();
  return price;
}

export async function openCart(page, price) {
  const cart = page.getByRole("dialog", { name: "Корзина" });
  if (!(await cart.isVisible())) await button(page, "Открыть корзину").click();
  await cart.getByText(product, { exact: true }).first().waitFor();
  await cart.getByText(price).first().waitFor();
  return cart;
}

function details(page, subject, order) {
  return page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      response.request().method() === "GET" &&
      url.pathname ===
        "/api/rbac/subjects/" + subject + "/ecommerce-module/orders" &&
      [...url.searchParams.values()].includes(order)
    );
  });
}

export async function pay(page, id, email, price) {
  await visit(page, "/ru/rbac/subjects/wallets");
  const title = "Счёт покупателя";
  await page.getByLabel("Название счёта").fill(title);
  await page.getByRole("checkbox", { name: "RUB", exact: true }).check();
  await button(page, "Открыть счёт").click();
  await page.getByRole("region", { name: "Остаток счёта" }).waitFor();
  await page.getByText("Настройки счёта", { exact: true }).click();
  await choose(page, page, "Обслуживающий банк", bank);
  await button(page, "Подключить банк").click();
  await button(page, "Отключить обслуживание").waitFor();
  const cart = await openCart(page, price);
  const comment = "Личный заказ " + randomUUID();
  await choose(page, cart, "Способ оплаты", "dummy");
  await choose(page, cart, "Кошелёк для зачисления RUB", title);
  await cart.getByLabel("Email для чека").fill(email);
  await cart.getByLabel("Комментарий к заказу").fill(comment);
  await button(cart, "Перейти к оплате").click();
  await cart
    .getByText("Тестовый платёж подтверждён.")
    .waitFor({ timeout: 90000 });
  await link(cart, "Проверить заказ").click();
  await page.getByRole("heading", { name: "Заказы", exact: true }).waitFor();
  const article = page.getByRole("article").filter({ hasText: product });
  await article.getByText(price).first().waitFor();
  const entry = article.getByRole("link", { name: /Заказ №/ });
  const path = await entry.getAttribute("href");
  const order = path.split("/").at(-1);
  const [response] = await Promise.all([
    details(page, id, order),
    entry.click(),
  ]);
  expect(response.status()).toBe(200);
  expect((await response.json()).data.map((row) => row.id)).toEqual([order]);
  await page.getByText(comment, { exact: true }).waitFor();
  return { order, path, comment, ownerUrl: response.url() };
}

export async function denied({ page, id }, { path, order, comment, ownerUrl }) {
  const [response] = await Promise.all([
    details(page, id, order),
    visit(page, path),
  ]);
  expect(response.status()).toBe(200);
  expect((await response.json()).data).toEqual([]);
  await page
    .getByRole("status")
    .filter({ hasText: "Заказ недоступен." })
    .waitFor();
  expect(await page.getByText(comment).count()).toBe(0);
  expect(await page.getByRole("heading", { name: /Заказ №/ }).count()).toBe(0);

  // The direct owner URL must also be protected. Only the current visitor's
  // request supplies credentials, never the owner's browser context.
  const authorization = response.request().headers().authorization;
  expect(Boolean(authorization)).toBe(true);
  const result = await page.evaluate(
    async ({ url, authorization, comment }) => {
      const result = await fetch(url, { headers: { authorization } });
      const payload = await result.json();
      return {
        status: result.status,
        disclosed:
          Boolean(payload.data) || JSON.stringify(payload).includes(comment),
      };
    },
    { url: ownerUrl, authorization, comment },
  );
  expect([401, 403]).toContain(result.status);
  expect(result.disclosed).toBe(false);
}
