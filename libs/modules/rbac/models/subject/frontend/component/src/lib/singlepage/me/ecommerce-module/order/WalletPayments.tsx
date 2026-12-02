"use client";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import { api } from "@sps/rbac/models/subject/sdk/client";

export function WalletPayments({
  subjectId,
  orderId,
  storeId,
  language,
}: {
  subjectId: string;
  orderId: string;
  storeId?: string;
  language: string;
}) {
  const reading = api.walletRead({
    id: subjectId,
    data: { operation: "orderPayments", orderId, storeId },
  });
  const overview = api.walletAccounts({
    id: subjectId,
    enabled: Boolean(reading.data?.length),
  });
  const ru = language === "ru";
  const feePayers = {
    sender: ru ? "Покупатель" : "Buyer",
    recipient: ru ? "Магазин" : "Store",
  };
  const code = (id: string) =>
    overview.data?.currencies.find((c) => c.id === id)?.code ?? id;
  if (reading.isError)
    return (
      <p role="status" className="text-sm">
        {ru
          ? "Расчёты по заказу недоступны."
          : "Order settlements are unavailable."}
      </p>
    );
  if (!reading.data?.length) return null;
  const purposes: Record<string, string> = {
    purchase: ru ? "Оплата" : "Payment",
    refund: ru ? "Возврат" : "Refund",
    "work-expense": ru ? "Расход по работе" : "Work expense",
    "service-fee": ru ? "Комиссия" : "Fee",
    "fee-refund": ru ? "Возврат комиссии" : "Fee refund",
    "exchange-debit": ru ? "Списано при обмене" : "Exchange debit",
    "exchange-credit": ru ? "Зачислено при обмене" : "Exchange credit",
  };
  return (
    <section className="grid gap-3 rounded-xl border bg-white p-4 text-sm">
      <h2 className="text-lg font-semibold">
        {ru ? "Расчёты по заказу" : "Order settlements"}
      </h2>
      {reading.data.map((row) => (
        <article
          key={row.id}
          className="grid gap-2 border-b pb-3 last:border-0"
        >
          <strong>
            {row.allocationStatus === "unallocated"
              ? ru
                ? "Требует распределения"
                : "Awaiting allocation"
              : row.allocationStatus === "legacy"
                ? ru
                  ? "Расход по задаче"
                  : "Task expense"
                : purposes[row.purpose] || row.purpose}{" "}
            · {formatCurrencyAmount(row.amount, language)}{" "}
            {code(row.currencyId)}
          </strong>
          <p className="break-all">
            {ru ? "Квитанция" : "Receipt"} № {row.receiptId}
          </p>
          {(row.feePayer || row.feeRecipientStoreId) && (
            <dl className="grid gap-1">
              {row.feePayer && (
                <div className="flex flex-wrap gap-2">
                  <dt>{ru ? "Плательщик комиссии" : "Fee payer"}</dt>
                  <dd>{feePayers[row.feePayer]}</dd>
                </div>
              )}
              {row.feeRecipientStoreId && (
                <div className="flex flex-wrap gap-2">
                  <dt>{ru ? "Получатель комиссии" : "Fee recipient"}</dt>
                  <dd className="break-all">{row.feeRecipientStoreId}</dd>
                </div>
              )}
            </dl>
          )}
          {row.exchangeTerms && (
            <dl className="grid gap-1 rounded-md bg-[#f4f6ef] p-3">
              {[
                [ru ? "Банк" : "Bank", row.exchangeTerms.storeId],
                ["SKU", row.exchangeTerms.sku],
                [
                  ru ? "Версия предложения" : "Offer version",
                  row.exchangeTerms.versionId,
                ],
                [
                  ru ? "Сторона банка" : "Bank side",
                  row.exchangeTerms.side === "bid"
                    ? ru
                      ? "Покупка"
                      : "Buy"
                    : ru
                      ? "Продажа"
                      : "Sell",
                ],
                [
                  ru ? "Принятый курс" : "Accepted rate",
                  formatCurrencyAmount(row.exchangeTerms.rate, language) +
                    " " +
                    (row.exchangeTerms.side === "bid"
                      ? code(row.exchangeTerms.targetCurrencyId) +
                        " / " +
                        code(row.exchangeTerms.sourceCurrencyId)
                      : code(row.exchangeTerms.sourceCurrencyId) +
                        " / " +
                        code(row.exchangeTerms.targetCurrencyId)),
                ],
                [
                  ru ? "Списано" : "Debited",
                  formatCurrencyAmount(row.exchangeTerms.debit, language) +
                    " " +
                    code(row.exchangeTerms.sourceCurrencyId),
                ],
                [
                  ru ? "Зачислено" : "Credited",
                  formatCurrencyAmount(row.exchangeTerms.credit, language) +
                    " " +
                    code(row.exchangeTerms.targetCurrencyId),
                ],
              ].map(([label, value]) => (
                <div key={label} className="flex flex-wrap gap-2">
                  <dt>{label}</dt>
                  <dd className="break-all">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          {row.originalReceiptId && (
            <p className="break-all">
              {ru ? "Исходная квитанция" : "Original receipt"} №{" "}
              {row.originalReceiptId}
            </p>
          )}
          {row.refundedAmount && (
            <p>
              {ru ? "Возвращено" : "Refunded"} ·{" "}
              {formatCurrencyAmount(row.refundedAmount, language)}{" "}
              {code(row.currencyId)}
            </p>
          )}
        </article>
      ))}
    </section>
  );
}
