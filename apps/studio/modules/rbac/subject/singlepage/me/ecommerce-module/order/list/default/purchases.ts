import { downloadOrderFixture } from "../../../../../../../../file-storage/file/singlepage/order-delivery/fixture";
import orders from "./orders.json";
import type { IOrder } from "../customer-default/interface";

export function purchaseOrders(language: "ru" | "en") {
  const en = language === "en";
  const labels: Record<string, string> = en
    ? {
        Paying: "Awaiting payment",
        Failed: "Payment failed",
        Paid: "Paid",
        Canceling: "Canceling",
      }
    : {
        Paying: "Ожидает оплаты",
        Failed: "Ошибка оплаты",
        Paid: "Оплачен",
        Canceling: "Отменяется",
      };
  const formatDate = new Intl.DateTimeFormat(en ? "en-GB" : "ru-RU", {
    dateStyle: "long",
    timeZone: "UTC",
  });
  return orders.map((row) => {
    const date = formatDate.format(new Date(row.date));
    const title = en ? "Service purchase" : "Покупка услуги";
    const order: IOrder = {
      id: row.id,
      date,
      status: labels[row.status] ?? row.status,
      lines: [
        {
          id: row.id + "-service",
          productId: "service",
          title,
          quantity: 1,
          priceLabel: row.total,
        },
      ],
      checkout: {
        total: row.total,
        downloadReceipt:
          row.status === "Paid"
            ? () =>
                downloadOrderFixture({
                  id: row.id,
                  kind: "receipt",
                  filename: "receipt-" + row.id + ".pdf",
                })
            : undefined,
        paidAt: row.status === "Paid" ? date : undefined,
        canRepeatPayment: row.canRepeatPayment,
      },
    };
    return order;
  });
}
