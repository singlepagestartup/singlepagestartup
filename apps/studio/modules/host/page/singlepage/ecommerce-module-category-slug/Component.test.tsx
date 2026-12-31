import { expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Page } from "../..";
import { variant } from "./interface";

function page(categorySlug?: string, language?: "ru" | "en") {
  return JSDOM.fragment(
    renderToStaticMarkup(
      <Page
        variant={variant}
        language={language}
        categorySlug={categorySlug}
      />,
    ),
  ).querySelector("main")!;
}

test("the public category shows the localized cover, description and current offer", () => {
  const main = page();
  expect(
    main.querySelector("[data-ds-route]")?.getAttribute("data-ds-route"),
  ).toBe("/ecommerce/categories/[ecommerce.categories.slug]");
  expect(main.querySelectorAll("h1")).toHaveLength(1);
  expect(main.querySelector("h1")?.textContent).toBe("Дизайн");
  expect(main.querySelector("img")?.getAttribute("src")).toContain(
    "next-server-client-square.png",
  );
  expect(main.textContent).toContain(
    "Лендинги и визуальное оформление проектов на SPS.",
  );
  expect(main.textContent).toContain("Товары в категории");
  expect(main.querySelector("h3")?.textContent).toBe("Лендинг");
  const link = main.querySelector("h3 a")!;
  expect(decodeURIComponent(link.getAttribute("href")!)).toContain(
    "args=productSlug:framework-landing",
  );
  expect(link.getAttribute("target")).toBe("_top");
  expect(main.textContent).toContain("Нет доступных предложений.");
  expect(main.querySelector("button:enabled")).toBeNull();
  expect(main.querySelector('input[type="search"]')).toBeNull();
});
test("the other category links keep their own products and previous interactive catalogue", () => {
  const dev = page("web-development");
  expect(dev.querySelector("h1")?.textContent).toBe("Разработка");
  expect(dev.querySelector("h3")?.textContent).toBe("Разработка стартапа");
  expect(page("framework-business").querySelectorAll("h3")).toHaveLength(2);
  expect(page("framework-business").querySelector("h3")?.textContent).toBe(
    "Бриф бизнеса",
  );
  expect(page("design", "en").querySelector("h3")?.textContent).toBe(
    "Landing page",
  );
  expect(
    page("development", "en").querySelector('input[type="search"]'),
  ).toBeTruthy();
  expect(page("missing").querySelector("h1")?.textContent).toBe(
    "Страница не найдена",
  );
});
