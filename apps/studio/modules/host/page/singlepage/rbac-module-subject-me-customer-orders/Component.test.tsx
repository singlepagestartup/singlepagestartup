import { expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { Component as Product } from "../../../../ecommerce/product";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Page } from "../..";
import { variant } from "./interface";

test("customer orders page supports the list, paging and direct paid order with support", () => {
  const page = renderToStaticMarkup(
    <Page variant={variant} view="paginated" />,
  );
  expect(page).toContain('data-ds-route="/rbac/subjects/orders"');
  expect(page).toContain("1–20 из 25");
  const order = renderToStaticMarkup(<Page variant={variant} view="detail" />);
  expect(order).toContain(
    'data-ds-route="/rbac/subjects/orders/[ecommerce.orders.id]"',
  );
  expect(order.match(/<h1\b/g)).toHaveLength(1);
  expect(order).toContain("Ежедневник для планирования");
  expect(order).not.toContain("Написать продавцу");
  expect(order).toContain(
    'data-ds-block="social.widget.chat-overview-default"',
  );
  expect(order).toContain('role="log"');
  expect(order).toContain("Скачать чек");
  const subscription = renderToStaticMarkup(
    <Page variant={variant} view="subscription" />,
  );
  expect(subscription).toContain("Отключить автопродление");
  expect(subscription).toContain(
    'data-ds-block="social.widget.chat-overview-default"',
  );
  expect(subscription).toContain('data-id="b8fa1001"');
  expect(subscription).toContain("Отправить сообщение");
});

test("checkout and order details use the compact Ecommerce product with a working catalogue link", () => {
  for (const [view, id, title, quantity, unit, total] of [
    ["detail", "planner", "Daily planner", 1, "₽890", "890 ₽"],
    ["subscription", "studio", "Studio subscription", 1, "₽1,500", "1 500 ₽"],
  ] as const) {
    const order = JSDOM.fragment(
      renderToStaticMarkup(
        <Page variant={variant} view={view} language="en" />,
      ),
    );
    const row = order.querySelector(
      `[data-ds-block="ecommerce.product.cart-default"][data-id="${id}"]`,
    )!;
    expect(row.querySelector("img")?.alt).toBe(title);
    expect(row.textContent).toContain(unit + " each");
    expect(row.textContent).toContain("Qty: " + quantity);
    expect(row.textContent).toContain(total);
    expect(row.querySelector("button")).toBeNull();
    expect(order.textContent).not.toContain("unavailable");
    const link = new URL(row.querySelector("a")!.href, "http://localhost");
    expect(link.searchParams.get("path")).toEndWith(
      "ecommerce-module-product-slug--default",
    );
    const slug = link.searchParams
      .get("args")
      ?.match(/productSlug:([\w-]+)/)?.[1];
    const page = JSDOM.fragment(
      renderToStaticMarkup(
        <Page
          variant="ecommerce-module-product-slug"
          productSlug={slug}
          language="en"
        />,
      ),
    );
    expect(page.querySelector("h1")!.textContent).toBe(title);
    expect(page.querySelector("#product-purchase")!.textContent).toContain(
      unit,
    );
  }
});

test("current unit price and saved order subtotal can differ, including on an archived line", () => {
  const product = (id: string, priceLabel?: string) =>
    JSDOM.fragment(
      renderToStaticMarkup(
        <Product
          variant="customer-order-line"
          language="ru"
          data={{ id, title: { ru: "Разбор кампании" } }}
          quantity={2}
          priceLabel={priceLabel}
        />,
      ),
    );
  const current = product("review", "2 800 ₽");
  expect(current.textContent).toContain("1 500 ₽ за шт.");
  expect(current.textContent).toContain("2 шт.");
  expect(current.textContent).toContain("2 800 ₽");
  expect(current.textContent).not.toContain("3 000 ₽");
  const archived = product("removed", "2 800 ₽");
  expect(archived.querySelector("a")).toBeNull();
  expect(archived.textContent).toContain("2 800 ₽");
  expect(archived.textContent).toContain("Разбор кампании");
  expect(product("removed").textContent).toContain("Цена не сохранилась");
});
