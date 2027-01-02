import { downloadOrderFixture } from "../../../../file-storage/file/singlepage/order-delivery/fixture";
import { orderProducts } from "../../../product";
import type { IOrder } from "./interface";

export function orderLine(
  productId: keyof typeof orderProducts,
  quantity: number,
  priceLabel: string,
  language: "en" | "ru",
): IOrder["lines"][number] {
  const product = orderProducts[productId];
  return {
    id: productId,
    productId,
    slug: product.slug,
    title: product.title[language],
    coverUrl: product.image,
    quantity,
    priceLabel,
  };
}

function customerOrders(language: "ru" | "en"): IOrder[] {
  const en = language === "en";
  const paidDate = en ? "19 November 2026" : "19 ноября 2026 г.";
  const plannerTotal = "890 ₽";
  return [
    {
      id: "43db82a7",
      date: en ? "26 November 2026" : "26 ноября 2026 г.",
      status: en ? "Awaiting payment" : "Ожидает оплаты",
      checkout: {
        canRepeatPayment: true,
        email: "buyer@example.com",
        paymentMethod: en ? "Test payment" : "Тестовая оплата",
        total: "7 900 ₽",
      },
      lines: [
        orderLine("strategy", 1, "4 900 ₽", language),
        orderLine("review", 2, "3 000 ₽", language),
      ],
    },
    {
      id: "a6df304c",
      date: paidDate,
      status: en ? "Paid" : "Оплачен",
      checkout: {
        email: "buyer@example.com",
        paymentMethod: en ? "Bank card" : "Банковская карта",
        paidAt: paidDate,
        comment: en
          ? "Call an hour before delivery."
          : "Позвоните за час до доставки.",
        delivery: en
          ? "Courier to 10 Lesnaya Street, Moscow"
          : "Курьером, Москва, ул. Лесная, д. 10",
        total: plannerTotal,
        downloadReceipt: () =>
          downloadOrderFixture({
            id: "a6df304c",
            kind: "receipt",
            filename: "receipt-a6df304c.pdf",
          }),
      },
      lines: [orderLine("planner", 1, plannerTotal, language)],
    },
  ];
}
export const orders = customerOrders("ru");
export const englishOrders = customerOrders("en");
