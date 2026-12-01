"use client";
import { Button } from "@sps/shared-ui-shadcn/button";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import Decimal from "decimal.js";
import { useRef, useState } from "react";
import { api } from "@sps/rbac/models/subject/sdk/client";
import type { IAccountOrderMovement } from "@sps/rbac/models/subject/sdk/model";

export function WalletPayments({
  subjectId,
  orderId,
  storeId,
  language,
  allowRefund = false,
}: {
  subjectId: string;
  orderId: string;
  storeId?: string;
  language: string;
  allowRefund?: boolean;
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
          {row.refundableAmount !== undefined && (
            <dl className="grid gap-1">
              {[
                [ru ? "Подлежит возврату" : "Refundable", row.refundableAmount],
                [ru ? "Возвращено" : "Refunded", row.refundedAmount],
                [
                  ru ? "Осталось к возврату" : "Remaining refundable",
                  row.remainingRefundable,
                ],
              ].map(
                ([label, amount]) =>
                  amount !== undefined && (
                    <div key={label} className="flex flex-wrap gap-2">
                      <dt>{label}</dt>
                      <dd>
                        {formatCurrencyAmount(amount, language)}{" "}
                        {code(row.currencyId)}
                      </dd>
                    </div>
                  ),
              )}
            </dl>
          )}
          {allowRefund &&
            storeId &&
            row.purpose === "purchase" &&
            row.source === "wallet" &&
            (row.remainingRefundable === undefined ||
              /[1-9]/.test(row.remainingRefundable)) && (
              <Refund
                subjectId={subjectId}
                storeId={storeId}
                orderId={orderId}
                row={row}
                language={language}
                onSuccess={() => void reading.refetch()}
              />
            )}
        </article>
      ))}
    </section>
  );
}
function Refund({
  subjectId,
  orderId,
  storeId,
  row,
  language,
  onSuccess,
}: {
  subjectId: string;
  storeId: string;
  orderId: string;
  row: IAccountOrderMovement;
  language: string;
  onSuccess: () => void;
}) {
  const ru = language === "ru";
  const [amount, setAmount] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const key = useRef(""),
    inFlight = useRef(false);
  async function submit() {
    if (inFlight.current) return;
    const value = amount.trim().replace(",", ".");
    if (
      !/^\d+(?:\.\d+)?$/.test(value) ||
      !new Decimal(value).gt(0) ||
      (row.remainingRefundable !== undefined &&
        new Decimal(value).gt(row.remainingRefundable))
    ) {
      setMessage(
        ru
          ? "Укажите положительную сумму в пределах остатка к возврату."
          : "Enter a positive amount within the remaining refundable balance.",
      );
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setMessage("");
    if (!key.current) key.current = crypto.randomUUID();
    try {
      const result = await api.walletCommand({
        id: subjectId,
        data: {
          operation: "refund",
          orderId,
          storeId,
          transactionId: row.receiptId,
          amount: value,
          operationKey: key.current,
        },
      });
      setMessage(
        (ru ? "Квитанция возврата № " : "Refund receipt #") + result.receiptId,
      );
      key.current = "";
      setAmount("");
      onSuccess();
    } catch (e) {
      setMessage(
        e instanceof Error
          ? e.message
          : ru
            ? "Не удалось вернуть средства."
            : "Refund failed.",
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return (
    <details>
      <summary className="cursor-pointer font-medium">
        {ru ? "Частичный возврат" : "Partial refund"}
      </summary>
      <form
        className="mt-2 grid max-w-sm gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label>
          {ru ? "Сумма возврата" : "Refund amount"}
          <input
            inputMode="decimal"
            maxLength={100}
            required
            className="mt-1 h-11 w-full rounded-md border px-3"
            value={amount}
            disabled={busy}
            onChange={(e) => {
              key.current = "";
              setAmount(e.target.value);
              setMessage("");
            }}
          />
        </label>
        <Button
          variant="ghost"
          className="min-h-11 w-fit rounded-md bg-[#173b26] px-4 font-semibold text-white"
          disabled={busy}
        >
          {ru ? "Подтвердить возврат" : "Confirm refund"}
        </Button>
        {message && (
          <p role="status" className="break-all">
            {message}
          </p>
        )}
      </form>
    </details>
  );
}
