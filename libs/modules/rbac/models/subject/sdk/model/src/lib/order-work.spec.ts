import { randomUUID } from "node:crypto";
import { orderPaymentMessageKey, readOrderPaymentNotice } from "./order-work";

const invoice = {
  eventId: randomUUID(),
  orderId: randomUUID(),
  invoiceId: randomUUID(),
  amount: "500",
  currency: "RUB",
};

function message(reference: {
  transactionId?: string;
  paymentIntentId?: string;
}) {
  return {
    variant: "customer-work",
    workReplyKey: orderPaymentMessageKey(invoice.eventId),
    metadata: { orderPayment: { ...invoice, ...reference } },
  };
}

it.each(["transactionId", "paymentIntentId"])(
  "recognizes a verified order notice linked by %s",
  (key) => {
    const notice = message({ [key]: randomUUID() });
    expect(readOrderPaymentNotice(notice)).toEqual(
      notice.metadata.orderPayment,
    );
    expect(
      readOrderPaymentNotice({
        ...notice,
        workReplyKey: orderPaymentMessageKey(randomUUID()),
      }),
    ).toBeUndefined();
    expect(
      readOrderPaymentNotice(message({ [key]: "invalid" })),
    ).toBeUndefined();
  },
);

it("ignores an invoice without a payment reference", () => {
  expect(readOrderPaymentNotice(message({}))).toBeUndefined();
});
