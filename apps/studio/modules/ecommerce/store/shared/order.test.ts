import { expect, test } from "bun:test";
import { demoWorkflows } from "../../../crm/shared/demo-workflows";
import { companies, storeData } from "./fixture";
import { editOrder, paidAmount, settled, subtotal } from "./order";
import { chatId, ensureChats } from "./store";

const shop = () => storeData(companies[0], demoWorkflows, "en");

test("only settled payments count, even after a change to fulfillment", () => {
  const data = shop();
  const paid = data.orders.find((x) => x.id === "ЗК-514")!;
  expect(subtotal(paid.items, "RUB")).toEqual("15700");
  expect(paid.payment?.transaction?.amount).toEqual("15700");
  expect(paid.payment?.receipt).toBeDefined();
  const next = editOrder(data, paid.id, "packaging", true);
  const updated = next.orders!.find((x) => x.id === paid.id)!;
  expect(updated.state).toBe("packaging");
  expect(
    next.crm!.tasks.find((t) => t.order?.id === paid.id)?.order?.state,
  ).toBe("Packaging");
  expect(updated.payment).toBe(paid.payment);
  expect(paidAmount(updated.payment, updated.items, true)).toContain("15,700");
  expect(paid.state).toBe("paid");
});
test("an open invoice or absent payment cannot be confirmed by hand", () => {
  const data = shop();
  const open = data.orders.find((x) => x.state === "paying")!;
  expect(open.payment?.invoice.status).toBe("open");
  expect(open.payment?.transaction).toBeUndefined();
  expect(open.payment?.receipt).toBeUndefined();
  expect(settled(open.payment)).toBe(false);
  for (const order of data.orders.filter(
    (x) => x.state === "new" || x.state === "paying",
  )) {
    expect(editOrder(data, order.id, "paid", false)).toEqual({});
    expect(paidAmount(order.payment, order.items, true)).toMatch(/\b0$/);
  }
});
test("orders for the same customer and employees each get their own conversation", () => {
  const data = shop();
  const storeId = data.company.id;
  const order = data.orders[0];
  const key = chatId(storeId, "order", order.id);
  const duplicateId = data.crm.people[0].id;
  const saved = data.chats[key];
  saved.messages.push({
    id: "message",
    body: "Sent",
    time: "12:00",
    attachments: [],
  });
  const next = ensureChats({
    ...data,
    orders: [...data.orders, { ...order, id: duplicateId }],
    crm: {
      ...data.crm,
      people: [...data.crm.people, { ...data.crm.people[0], id: "added" }],
    },
  });
  expect(next[key]).toBe(saved);
  expect(next[chatId(storeId, "order", duplicateId)].memberId).toBe(
    order.customer,
  );
  expect(next[chatId(storeId, "order", duplicateId)].messages).toEqual([]);
  expect(next[chatId(storeId, "employee", duplicateId)].memberId).toBe(
    duplicateId,
  );
  expect(next[chatId(storeId, "employee", "added")].messages).toEqual([]);
  expect(next[chatId(companies[1].id, "order", order.id)]).toBeUndefined();
});
