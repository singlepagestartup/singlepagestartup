import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Page } from "../..";
import { variant } from "./interface";

test("customer orders page supports the list, paging and direct paid order with support", () => {
  const page = renderToStaticMarkup(
    <Page variant={variant} view="paginated" />,
  );
  expect(page).toContain('data-ds-route="/rbac/subjects/orders"');
  expect(page).toContain("1–20 из 21");
  const order = renderToStaticMarkup(<Page variant={variant} view="detail" />);
  expect(order).toContain(
    'data-ds-route="/rbac/subjects/orders/[ecommerce.orders.id]"',
  );
  expect(order.match(/<h1\b/g)).toHaveLength(1);
  expect(order).toContain("Ежедневник для планирования");
  expect(order).toContain("Написать продавцу");
  const subscription = renderToStaticMarkup(
    <Page variant={variant} view="subscription" />,
  );
  expect(subscription).toContain("Отключить автопродление");
});
