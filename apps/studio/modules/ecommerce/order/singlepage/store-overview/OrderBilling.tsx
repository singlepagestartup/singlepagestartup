import { Component as FileStorageModuleFile } from "../../../../file-storage/file";
import { Component as BillingModuleTransaction } from "../../../../billing/transaction";
import { Component as BillingModuleInvoice } from "../../../../billing/invoice";
import { Component as BillingModulePaymentIntent } from "../../../../billing/payment-intent";
import { Panel } from "../../../../shared/store-fields";
import { money } from "../../../store/shared/catalog";
import {
  lineTotal,
  settled,
  type StoreOrder,
} from "../../../store/shared/order";

export function OrderBilling({
  order,
  en,
}: {
  order: StoreOrder;
  en: boolean;
}) {
  const title = en ? "Billing" : "Оплата";
  if (!order.payment)
    return (
      <Panel title={title}>
        <p className="text-sm text-muted-foreground">
          {en
            ? "No payment has been initiated for this order."
            : "Оплату этого заказа ещё не начинали."}
        </p>
      </Panel>
    );
  const { intent, invoice, transaction, receipt } = order.payment;
  const amount = (value: string) => money(value, intent.currency, en);
  const date = (iso: string) =>
    new Date(iso).toLocaleString(en ? "en-GB" : "ru-RU", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  const paid = settled(order.payment);
  const invoiceLabel = en ? "Invoice" : "Счёт";
  const intentLabel = en ? "Payment intent" : "Платёжное намерение";
  const sum = en ? "Amount" : "Сумма";
  const when = en ? "Date" : "Дата";
  const ref: [string, string] = [en ? "Order" : "Заказ", "№" + order.id];
  return (
    <Panel
      title={title}
      action={
        <span
          className={
            "rounded-full px-2.5 py-1 text-xs font-medium " +
            (paid
              ? "bg-emerald-100 text-emerald-950"
              : "bg-amber-100 text-amber-950")
          }
        >
          {paid
            ? en
              ? "Paid"
              : "Оплачено"
            : en
              ? "Awaiting payment"
              : "Ожидает оплаты"}
        </span>
      }
    >
      <div className="min-w-0 divide-y divide-border border-t border-border">
        <BillingModulePaymentIntent
          variant="order-record"
          id={intent.id}

          en={en}
          status={
            intent.status === "succeeded"
              ? en
                ? "Succeeded"
                : "Завершено"
              : en
                ? "Action required"
                : "Требуется действие"
          }
          rows={[ref, [sum, amount(intent.amount)], [invoiceLabel, invoice.id]]}
        />
        <BillingModuleInvoice
          variant="order-record"
          id={invoice.id}

          en={en}
          status={
            invoice.status === "paid"
              ? en
                ? "Paid"
                : "Оплачен"
              : en
                ? "Open"
                : "Выставлен"
          }
          rows={[
            [when, date(invoice.date)],
            [
              en ? "Payment method" : "Способ оплаты",
              invoice.provider === "wallet"
                ? en
                  ? "Wallet"
                  : "Кошелёк"
                : "Stripe",
            ],
            [sum, amount(invoice.amount)],
            [intentLabel, intent.id],
          ]}
        />
        {transaction && (
          <BillingModuleTransaction
            variant="order-record"
            id={transaction.id}

            en={en}
            status={en ? "Posted" : "Проведена"}
            rows={[
              [when, date(transaction.date)],
              [
                en ? "Operation" : "Операция",
                transaction.operationType + " · " + transaction.kind,
              ],
              [sum, amount(transaction.amount)],
              [invoiceLabel, invoice.id],
            ]}
          />
        )}
        {receipt && (
          <FileStorageModuleFile
            variant="order-record"
            id={receipt.id}

            en={en}
            status={en ? "Issued" : "Сформирован"}
            rows={[
              ref,
              [when, date(receipt.date)],
              [invoiceLabel, invoice.id],
              ...order.items.map((row): [string, string] => [
                row.title + " × " + row.quantity,
                money(lineTotal(row).toString(), row.currency, en),
              ]),
              [en ? "Total" : "Итого", amount(intent.amount)],
            ]}
          />
        )}
      </div>
    </Panel>
  );
}
