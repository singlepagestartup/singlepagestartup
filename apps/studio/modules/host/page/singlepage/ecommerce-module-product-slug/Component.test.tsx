import { expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Page } from "../..";
import { variant } from "./interface";

function page(productSlug?: string) {
  const root = JSDOM.fragment(
    renderToStaticMarkup(<Page variant={variant} productSlug={productSlug} />),
  );
  expect(root.querySelectorAll("main")).toHaveLength(1);
  const main = root.querySelector("main")!;
  expect(main.querySelectorAll("h1")).toHaveLength(1);
  expect(
    main.querySelector("[data-ds-route]")?.getAttribute("data-ds-route"),
  ).toBe(
    productSlug === "wallet-rub-deposit"
      ? "/ecommerce"
      : "/ecommerce/products/[ecommerce.products.slug]",
  );
  return main;
}

test("a single physical product includes gallery, product relations, seller options and checkout", () => {
  const main = page();
  expect(main.querySelector("h1")?.textContent).toBe("Moss stoneware mug");
  expect(
    main.querySelectorAll(
      '[data-relation="products-to-file-storage-module-files"][data-id] img[data-model="file"][data-id]',
    ),
  ).toHaveLength(2);
  expect(
    main.querySelectorAll(
      '[data-relation="products-to-attributes"][data-id] [data-model="attribute"][data-id]',
    ),
  ).toHaveLength(6);
  expect(
    main.querySelectorAll(
      '[data-relation="attribute-keys-to-attributes"][data-id] [data-model="attribute-key"][data-id]',
    ),
  ).toHaveLength(6);
  expect(
    main.querySelectorAll(
      '[data-relation="stores-to-products"][data-id] [data-model="store"][data-id]',
    ),
  ).toHaveLength(2);
  const widgets = main.querySelectorAll(
    '[data-relation="products-to-website-builder-module-widgets"][data-id] [data-module="website-builder"][data-model="widget"][data-id]',
  );
  expect(Array.from(widgets, (n) => n.getAttribute("data-variant"))).toEqual([
    "content-feature-split",
    "content-rich",
  ]);
  const purchase = main.querySelector("#product-purchase")!;
  for (const value of [
    "$38",
    "USD",
    "EUR",
    "Gift box",
    "Add to cart",
    "Buy now",
  ])
    expect(purchase.textContent).toContain(value);
  expect(
    purchase
      .querySelector('[aria-label="Increase quantity"]')
      ?.hasAttribute("disabled"),
  ).toBe(false);
});

test("service offers and deposits share an overview with different actions", () => {
  const service = page("website-development");
  expect(service.querySelector("h1")?.textContent).toBe("Website development");
  expect(service.querySelector("#product-purchase")?.textContent).toContain(
    "90 days",
  );
  expect(service.querySelector("#product-purchase")?.textContent).toContain(
    "$4,999",
  );
  const deposit = page("wallet-rub-deposit");
  expect(deposit.querySelector("h1")?.textContent).toBe(
    "Top up your RUB wallet",
  );
  expect(
    deposit.querySelector(
      "[data-variant=deposit-find] form button[type=submit]:enabled",
    ),
  ).toBeTruthy();
  expect(deposit.querySelector("#product-purchase")).toBeNull();
});
