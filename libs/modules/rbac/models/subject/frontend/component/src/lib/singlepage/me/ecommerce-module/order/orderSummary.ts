import {
  orderDisplayStatus,
  orderStatusLabel,
} from "@sps/ecommerce/models/order/sdk/model";
import type { IResult } from "@sps/rbac/models/subject/sdk/server";

export function orderSummary(
  order: IResult["IEcommerceModuleOrderListResult"][number],
  language: string,
) {
  const ru = language === "ru";
  const title = (ru ? "Заказ №" : "Order #") + order.id.slice(0, 8);
  const date = new Intl.DateTimeFormat(language, {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(order.createdAt));
  const displayStatus = orderDisplayStatus(
    order.status,
    order.customerDetails?.workState,
    order,
  );
  const status = orderStatusLabel(displayStatus, language);
  return { title, date, displayStatus, status };
}
