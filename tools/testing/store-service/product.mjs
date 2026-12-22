import { expect } from "bun:test";
import { button, link, visit } from "../authentication/session.mjs";

export async function createService(page, { storeSlug, title, price }) {
  await visit(page, "/ru/ecommerce/stores/" + storeSlug + "/products");
  await link(page, "Добавить товар").click();
  await page.getByLabel("Название", { exact: true }).fill(title);
  await page
    .getByLabel("Краткое описание", { exact: true })
    .fill("Проверю структуру фреймворка в GitHub и перечислю его модули.");
  await page
    .getByRole("combobox", { name: "Тип товара" })
    .getByText("Услуга с оплатой после приёмки")
    .waitFor();
  await page.getByRole("combobox", { name: "Валюта", exact: true }).click();
  await page
    .getByRole("option", { name: "Российский Рубль", exact: true })
    .click();
  await page.getByLabel(/^Цена · Российский Рубль/).fill(String(price));
  const [created] = await Promise.all([
    page.waitForResponse(
      (r) =>
        r.request().method() === "POST" &&
        new URL(r.url()).pathname.endsWith("/ecommerce-module/offers"),
    ),
    button(page, "Сохранить товар").click(),
  ]);
  expect(created.ok()).toBe(true);
  const {
    data: { product, offer },
  } = await created.json();
  expect(product.slug).toBeTruthy();
  await link(page, "Редактировать").waitFor();
  const path = new URL(page.url()).pathname;
  expect(path.endsWith("/products/" + product.id)).toBe(true);
  expect(offer.productId).toBe(product.id);
  return {
    path,
    title,
    slug: product.slug,
    price,
    productId: product.id,
    offerId: offer.id,
  };
}

export async function setResultPrice(page, product, reserveUsd) {
  await visit(page, product.path + "/edit");
  await page.getByRole("tab", { name: "Тариф", exact: true }).click();
  const mode = page.getByRole("combobox", { name: "Когда платит покупатель" });
  await mode.getByText("Фиксированная цена за результат").waitFor();
  await page
    .getByRole("combobox", { name: "Валюта цены" })
    .getByText(/^RUB/)
    .waitFor();
  const price = page.getByLabel("Цена за результат", { exact: true });
  expect(Number(await price.inputValue())).toBe(product.price);
  const reserve = page.getByLabel(/^Резерв на обращение/);
  await reserve.fill(String(reserveUsd));
  await button(page, "Сохранить условия оплаты").click();
  await page.getByText("Условия оплаты сохранены.", { exact: true }).waitFor();
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("tab", { name: "Тариф", exact: true }).click();
  await price.waitFor();
  expect(Number(await price.inputValue())).toBe(product.price);
  expect(Number(await reserve.inputValue())).toBe(reserveUsd);
}

export async function assignFunnel(page, product, funnel) {
  await visit(page, product.path + "/edit");
  const field = page.getByRole("combobox", { name: /Воронка услуги/ });
  await field.click();
  await page.getByRole("option", { name: funnel.name, exact: true }).click();
  await button(page, "Сохранить изменения").click();
  await page.getByText("Изменения сохранены.", { exact: true }).waitFor();
  await page.reload({ waitUntil: "domcontentloaded" });
  await field.getByText(funnel.name, { exact: true }).waitFor();
}
