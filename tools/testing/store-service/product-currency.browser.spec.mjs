/**
 * Given a merchant creates a physical product with a price in rubles,
 * when they replace the price with one in euros,
 * then a separate buyer sees the saved currency, unit price and total.
 */
import { expect, test } from "bun:test";
import { browserVisitors } from "../authentication/visitors.mjs";
import { createProductStore } from "../store-product-fixture";
import { steps } from "./steps.mjs";

const visitors = browserVisitors();

test("store.currency · Покупатель видит новую цену после смены валюты продавцом", async () => {
  const merchant = await visitors.arrive();
  await steps.register(merchant.page, visitors.servers, visitors.account());
  const store = await createProductStore(merchant.id);
  try {
    const product = await steps.createPhysicalProduct(merchant.page, {
      storeSlug: store.slug,
      title: store.title,
      price: "125,50",
    });
    const buyer = await visitors.arrive();
    await steps.openStoreProduct(buyer.page, product);
    expect(await steps.readProductPrice(buyer.page, "RUB")).toEqual({
      currency: "RUB",
      card: "125,5 ₽",
      unit: "125,5 ₽",
      total: "125,5 ₽",
      canOrder: true,
    });
    await steps.replaceRublePrice(merchant.page, product, "7,25");
    const euro = {
      currency: "EUR",
      card: "7,25 €",
      unit: "7,25 €",
      total: "7,25 €",
      canOrder: true,
    };
    expect(await steps.readProductPrice(buyer.page, "EUR")).toEqual(euro);
    await steps.openStoreProduct(buyer.page, product);
    expect(await steps.readProductPrice(buyer.page, "EUR")).toEqual(euro);
    await steps.addRublePrice(merchant.page, product, "150,75");
    await steps.selectProductCurrency(buyer.page, "RUB", 2);
    expect(await steps.readProductPrice(buyer.page, "RUB")).toEqual({
      currency: "RUB",
      card: "150,75 ₽",
      unit: "150,75 ₽",
      total: "301,5 ₽",
      canOrder: true,
    });
    await steps.removeRublePrice(merchant.page, product);
    expect(await steps.readRemovedCurrency(buyer.page)).toEqual({
      errors: ["Выбранная валюта недоступна. Выберите другую валюту."],
      canOrder: false,
    });
    await steps.selectProductCurrency(buyer.page, "EUR");
    expect(await steps.readProductPrice(buyer.page, "EUR")).toEqual({
      ...euro,
      total: "14,5 €",
    });
  } finally {
    await store.cleanup();
  }
}, 300000);
