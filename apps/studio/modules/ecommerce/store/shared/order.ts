import Decimal from "decimal.js";
import type { IStoreData, IOrderLine } from "./store";
import { money } from "./catalog";

// Studio uses the Ecommerce order status codes. Billing confirmations are separate.
const labels = {
  new: ["Новый", "New"],
  paying: ["Ожидает оплаты", "Awaiting payment"],
  paid: ["Оплачен", "Paid"],
  approving: ["Ожидает подтверждения", "Awaiting confirmation"],
  packaging: ["Собирается", "Packaging"],
  delivering: ["В пути", "Delivering"],
  delivered: ["Доставлен", "Delivered"],
  completed: ["Завершён", "Completed"],
  requested_cancelation: ["Запрошена отмена", "Cancellation requested"],
  canceling: ["Отменяется", "Canceling"],
  canceled: ["Отменён", "Canceled"],
  expired: ["Срок истёк", "Expired"],
} as const;
export type Status = keyof typeof labels;
export const statusLabel = (state: Status, en: boolean) =>
  labels[state][en ? 1 : 0];

export interface Payment {
  intent: {
    id: string;
    status: "succeeded" | "requires_action";
    amount: string;
    currency: string;
  };
  invoice: {
    id: string;
    provider: "wallet" | "stripe";
    status: "paid" | "open";
    amount: string;
    date: string;
  };
  transaction?: {
    id: string;
    amount: string;
    date: string;
    state: "posted";
    operationType: "checkout";
    kind: "transfer";
  };
  receipt?: { id: string; date: string };
}
export type StoreOrder = IStoreData["orders"][number];

export function lineTotal(row: IOrderLine) {
  return new Decimal(row.price).times(row.quantity);
}
export function subtotal(items: IOrderLine[], currency: string) {
  return items
    .filter((x) => x.currency === currency)
    .reduce((sum, x) => sum.plus(lineTotal(x)), new Decimal(0))
    .toString();
}
export function total(items: IOrderLine[], en: boolean) {
  return (
    [...new Set(items.map((x) => x.currency))]
      .map((c) => money(subtotal(items, c), c, en))
      .join(" · ") || "—"
  );
}
export function settled(payment?: Payment) {
  return (
    payment?.intent.status === "succeeded" && payment.invoice.status === "paid"
  );
}
export function paidAmount(
  payment: Payment | undefined,
  items: IOrderLine[],
  en: boolean,
) {
  if (!payment || !settled(payment))
    return money(0, items[0]?.currency ?? "RUB", en);
  return money(payment.intent.amount, payment.intent.currency, en);
}

export function editableStatuses(order: StoreOrder): Status[] {
  const { state, payment } = order;
  if (state === "canceled" || state === "expired") return [state];
  if (state === "canceling") return [state, "canceled"];
  if (state === "requested_cancelation") return [state, "canceling"];
  if (!settled(payment)) return [state, "requested_cancelation"];
  const steps: Status[] = [
    "paid",
    "approving",
    "packaging",
    "delivering",
    "delivered",
    "completed",
    "requested_cancelation",
  ];
  return [state, ...steps.filter((step) => step !== state)];
}

export function editOrder(
  data: IStoreData,
  id: string,
  state: Status,
  en: boolean,
): Partial<IStoreData> {
  const order = data.orders.find((x) => x.id === id);
  if (
    !order ||
    !editableStatuses(order).includes(state) ||
    state === order.state
  )
    return {};
  return {
    orders: data.orders.map((row) => (row.id === id ? { ...row, state } : row)),
    crm: {
      ...data.crm,
      tasks: data.crm.tasks.map((task) =>
        task.order?.id === id
          ? { ...task, order: { ...task.order, state: statusLabel(state, en) } }
          : task,
      ),
    },
  };
}
