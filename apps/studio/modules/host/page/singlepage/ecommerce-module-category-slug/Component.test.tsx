import { expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Page } from "../..";
import { variant } from "./interface";
import { catalogHref } from "../shared/Catalog";

test("the category includes a cover, a searchable collection and links to the service overview", () => {
  const main = JSDOM.fragment(
    renderToStaticMarkup(<Page variant={variant} />),
  ).querySelector("main")!;
  expect(
    main.querySelector("[data-ds-route]")?.getAttribute("data-ds-route"),
  ).toBe("/ecommerce/categories/[ecommerce.categories.slug]");
  expect(main.querySelectorAll("h1")).toHaveLength(1);
  expect(main.querySelector("h1")?.textContent).toBe("Development");
  expect(main.querySelector("img")).toBeTruthy();
  expect(main.querySelector('input[type="search"]')).toBeTruthy();
  expect(main.querySelector('a[href$="product-slug--service"]')).toBeTruthy();
  expect(main.textContent).not.toContain("Price unavailable");
});

test("each product type links directly to the right example", () => {
  for (const [slug, story] of [
    ["stoneware-mug", "default"],
    ["website-development", "service"],
    ["wallet-rub-deposit", "deposit"],
  ]) {
    expect(catalogHref("/ecommerce/products/" + slug)).toEndWith(
      "ecommerce-module-product-slug--" + story,
    );
  }
});
