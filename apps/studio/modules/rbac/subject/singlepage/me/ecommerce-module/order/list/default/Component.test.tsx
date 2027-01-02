import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Subject } from "../../../../../..";
import { AccountProvider } from "../../../../account/Account";
import { studioAccount } from "../../../../account/fixture";
import orders from "./orders.json";
import { purchaseOrders } from "./purchases";

test("purchase history links to individual orders and leaves actions in their details", () => {
  const html = renderToStaticMarkup(
    <AccountProvider account={studioAccount}>
      <Subject variant="me-ecommerce-module-order-list" />
    </AccountProvider>,
  );
  expect(html.match(/Перейти к заказу/g)).toHaveLength(orders.length);
  for (const row of orders)
    expect(html).toContain("/rbac/subjects/orders/" + row.id);
  expect(html).toContain("Ожидает оплаты");
  expect(html).not.toContain("Повторить заказ");
  expect(html).not.toContain("Чек");
  const list = purchaseOrders("en");
  expect(
    list.filter((row) => row.checkout?.downloadReceipt).map((row) => row.id),
  ).toEqual(orders.filter((row) => row.status === "Paid").map((row) => row.id));
  expect(
    list.filter((row) => row.checkout?.canRepeatPayment).map((row) => row.id),
  ).toEqual(orders.filter((row) => row.canRepeatPayment).map((row) => row.id));
});
