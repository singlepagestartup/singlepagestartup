import { expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Page } from "../..";
import { variant } from "./interface";

function page(productSlug?: string, withImage = false, language?: "ru" | "en") {
  return JSDOM.fragment(
    renderToStaticMarkup(
      <Page
        variant={variant}
        productSlug={productSlug}
        withImage={withImage}
        language={language}
      />,
    ),
  ).querySelector("main")!;
}

test("the business brief shows the correct category and blocks a purchase without a rate", () => {
  const main = page();
  expect(
    main.querySelector("[data-ds-route]")?.getAttribute("data-ds-route"),
  ).toBe("/ecommerce/products/[ecommerce.products.slug]");
  expect(main.querySelectorAll("h1")).toHaveLength(1);
  expect(main.querySelector("h1")?.textContent).toBe("Бриф бизнеса");
  expect(main.querySelector("article header img")).toBeNull();
  expect(main.querySelector("article nav a")?.textContent).toBe(
    "Бизнес и предложение",
  );
  expect(
    decodeURIComponent(
      main.querySelector("article nav a")!.getAttribute("href")!,
    ),
  ).toContain("args=categorySlug:framework-business");
  expect(main.textContent).toContain("Оплата в USD по расходу модели");
  expect(main.querySelector("#product-purchase select")?.textContent).toBe(
    "Услуги ИИ-агентов",
  );
  expect(
    main.querySelector("#product-purchase [role=status]")?.textContent,
  ).toBe("Тариф сейчас недоступен.");
  expect(
    main.querySelector("#product-purchase button:disabled")?.textContent,
  ).toBe("Добавить в корзину");
  expect(
    page(undefined, true).querySelector("article header img"),
  ).toBeTruthy();
  expect(page(undefined, false, "en").querySelector("h1")?.textContent).toBe(
    "Business brief",
  );
});

test("product slug identifies the service, deposit or cart demonstration", () => {
  expect(page("framework-landing").querySelector("h1")?.textContent).toBe(
    "Лендинг",
  );
  expect(page("framework-startup").querySelector("h1")?.textContent).toBe(
    "Разработка стартапа",
  );
  expect(
    page("wallet-rub-deposit")
      .querySelector("#product-purchase a")
      ?.getAttribute("href"),
  ).toContain("ecommerce-module-token-find--default");
  expect(page("website-development").querySelector("h1")?.textContent).toBe(
    "Website Development",
  );
  expect(page("missing").querySelector("h1")?.textContent).toBe(
    "Страница не найдена",
  );
});
