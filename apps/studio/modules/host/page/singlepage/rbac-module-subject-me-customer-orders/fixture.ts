import { purchaseOrders } from "../../../../rbac/subject/singlepage/me/ecommerce-module/order/list/default/purchases";
import {
  orders,
  englishOrders,
  orderLine,
} from "../../../../rbac/subject/singlepage/me/ecommerce-module/order/list/customer-default/fixture";
import type { IOrder } from "../../../../rbac/subject/singlepage/me/ecommerce-module/order/list/customer-default/interface";

export function orderHistory(
  language: "ru" | "en",
  paginated?: boolean,
  subscription?: boolean,
): IOrder[] {
  const en = language === "en";
  const [pending, paid] = en ? englishOrders : orders;
  const list = [pending, paid];
  if (subscription) {
    const total = "1 500 ₽";
    list.unshift({
      id: "b8fa1001",
      date: paid.date,
      status: paid.status,
      checkout: {
        paymentMethod: en ? "Personal account ·· 4821" : "Личный счёт ·· 4821",
        total,
        paidAt: paid.date,
        subscriptionPeriod: en
          ? "19 November – 18 December 2026"
          : "19 ноября – 18 декабря 2026 г.",
      },
      lines: [orderLine("studio", 1, total, language)],
    });
  }
  if (paginated) {
    for (let i = 0; i < 19; i++) {
      const date = new Intl.DateTimeFormat(en ? "en-GB" : "ru-RU", {
        dateStyle: "long",
      }).format(new Date(2026, 10, 18 - i));
      list.push({
        id: "a6df30" + String(49 - i),
        date,
        status: paid.status,
        lines: paid.lines,
        checkout: {
          total: paid.checkout?.total,
          paymentMethod: paid.checkout?.paymentMethod,
          paidAt: date,
        },
      });
    }
  }
  return [...list, ...purchaseOrders(language)];
}
