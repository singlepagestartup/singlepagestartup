import { expect } from "bun:test";
import { button, link, visit } from "../authentication/session.mjs";

export async function createService(page, { storeSlug, title, price }) {
  return createProduct(page, { storeSlug, title, price, service: true });
}

export async function createPhysicalProduct(page, { storeSlug, title, price }) {
  return createProduct(page, { storeSlug, title, price, service: false });
}

async function createProduct(page, { storeSlug, title, price, service }) {
  await visit(page, "/ru/ecommerce/stores/" + storeSlug + "/products");
  await link(page, "Добавить товар").click();
  await page.getByLabel("Название", { exact: true }).fill(title);
  const kind = page.getByRole("combobox", { name: "Тип товара" });
  if (service) {
    await page
      .getByLabel("Краткое описание", { exact: true })
      .fill("Проверю структуру фреймворка в GitHub и перечислю его модули.");
    await kind.getByText("Услуга с оплатой после приёмки").waitFor();
  } else {
    await kind.click();
    await page.getByRole("option", { name: "Физический товар" }).click();
  }
  await page.getByRole("combobox", { name: "Валюта", exact: true }).click();
  await page.getByRole("option", { name: /^Российский Рубль/ }).click();
  await page.getByLabel(/^Цена · Российский Рубль/).fill(String(price));
  const [created] = await Promise.all([
    page.waitForResponse(
      (r) =>
        r.request().method() === "POST" &&
        /^\/api\/rbac\/subjects\/[^/]+\/ecommerce-module\/stores\/[^/]+\/products$/.test(
          new URL(r.url()).pathname,
        ),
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

async function savePrices(page) {
  await button(page, "Сохранить изменения").click();
  await page.getByText("Изменения сохранены.", { exact: true }).waitFor();
}

export async function replaceRublePrice(page, product, price) {
  await visit(page, product.path + "/edit");
  await page.getByLabel(/^Цена · Российский Рубль/).waitFor();
  await page.getByRole("combobox", { name: "Валюта", exact: true }).click();
  await page.getByRole("option", { name: /^Euro/ }).click();
  await page.getByLabel(/^Цена · Euro/).fill(price);
  await savePrices(page);
}

export async function addRublePrice(page, product, price) {
  await visit(page, product.path + "/edit");
  await page.getByLabel(/^Цена · Euro/).waitFor();
  await button(page, "Добавить цену в другой валюте").click();
  await page
    .getByRole("combobox", { name: "Валюта", exact: true })
    .last()
    .click();
  await page.getByRole("option", { name: /^Российский Рубль/ }).click();
  await page.getByLabel(/^Цена · Российский Рубль/).fill(price);
  await savePrices(page);
}

export async function removeRublePrice(page, product) {
  await visit(page, product.path + "/edit");
  await page
    .getByRole("button", { name: /^Удалить цену · Российский Рубль/ })
    .click();
  await savePrices(page);
}

export async function openStoreProduct(page, product) {
  await visit(page, "/ru/ecommerce/products/" + product.slug);
  await page
    .getByRole("heading", { name: product.title, exact: true })
    .waitFor();
}

export async function selectProductCurrency(page, currency, quantity) {
  await page.getByRole("combobox", { name: "Валюта", exact: true }).click();
  await page.getByRole("option", { name: currency, exact: true }).click();
  if (quantity) {
    await page.getByLabel("Количество", { exact: true }).fill(String(quantity));
  }
}

export async function readRemovedCurrency(page) {
  const form = page.getByRole("article").filter({
    has: button(page, "Добавить в корзину"),
  });
  await form.getByText(/Выбранная валюта недоступна/).waitFor();
  return {
    errors: await form.getByRole("alert").allInnerTexts(),
    canOrder: await button(form, "Добавить в корзину").isEnabled(),
  };
}

export async function readProductPrice(page, currency) {
  const form = page.getByRole("article").filter({
    has: button(page, "Добавить в корзину"),
  });
  const field = form.getByRole("combobox", { name: "Валюта" });
  await field.filter({ hasText: currency }).waitFor();
  const unit = form.getByRole("status", { name: "Цена за 1 шт." });
  await unit.filter({ hasText: /\d\s+[₽€]/ }).waitFor();
  const unitPrice = await unit.innerText();
  const details = form
    .getByRole("heading", { name: "Характеристики" })
    .locator("..");
  const cardPrice = details.getByText(unitPrice, { exact: true });
  await cardPrice.waitFor();
  const summary = form.getByRole("region", { name: "Расчёт" });
  return {
    currency: await field.innerText(),
    card: await cardPrice.innerText(),
    unit: unitPrice,
    total: await summary
      .getByText("Итого", { exact: true })
      .locator("..")
      .getByRole("definition")
      .innerText(),
    canOrder: await button(form, "Добавить в корзину").isEnabled(),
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

export async function setMeteredPrice(page, product, reserveUsd) {
  await visit(page, product.path + "/edit");
  const tab = page.getByRole("tab", { name: "Тариф", exact: true });
  await tab.click();
  const mode = page.getByRole("combobox", { name: "Когда платит покупатель" });
  const metered = "За каждое выполненное действие";
  await mode.click();
  await page.getByRole("option", { name: metered, exact: true }).click();
  const reserve = page.getByLabel(/^Резерв на обращение/);
  await reserve.fill(String(reserveUsd));
  await page.getByLabel("Наценка магазина на работу, %").fill("10");
  await button(page, "Сохранить условия оплаты").click();
  await page.getByText("Условия оплаты сохранены.", { exact: true }).waitFor();
  await page.reload({ waitUntil: "domcontentloaded" });
  await tab.click();
  await mode.getByText(metered, { exact: true }).waitFor();
  expect(Number(await reserve.inputValue())).toBe(reserveUsd);
}
