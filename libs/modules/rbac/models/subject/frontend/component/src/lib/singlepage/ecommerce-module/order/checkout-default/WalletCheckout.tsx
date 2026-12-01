"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { api } from "@sps/rbac/models/subject/sdk/client";
import { Select } from "@sps/ui-adapter";
import type {
  IAccountPayment,
  IWalletCommandResults,
} from "@sps/rbac/models/subject/sdk/model";

export function WalletCheckout({
  subjectId,
  orderId,
  currencyId,
  language,
  disabled,
}: {
  subjectId: string;
  orderId: string;
  currencyId: string;
  language: string;
  disabled?: boolean;
}) {
  const ru = language === "ru";
  const reading = api.walletRead({
    id: subjectId,
    data: { operation: "checkoutOptions", orderId, currencyId },
  });
  const options = reading.data;
  const overview = api.walletAccounts({
    id: subjectId,
    enabled: Boolean(options?.wallets.length),
  });
  const [selected, setSelected] = useState(""),
    [pending, setPending] = useState(false),
    [error, setError] = useState("");
  const [accepted, setAccepted] = useState<
    IWalletCommandResults["preparePayment"] | null
  >(null);
  const [payment, setPayment] = useState<IAccountPayment | null>(null);
  const retry = useRef<{
    quoteId: string;
    walletId: string;
    operationKey: string;
  } | null>(null);
  const submitting = useRef(false);
  if (payment)
    return (
      <p role="status" className="break-all p-4 text-sm">
        {ru ? "Оплачено. Квитанция" : "Paid. Receipt"} № {payment.receiptId} ·{" "}
        <Link
          className="underline"
          href={`/${language}/rbac/subjects/orders/${orderId}`}
        >
          {ru ? "Открыть заказ" : "View order"}
        </Link>
      </p>
    );
  if (
    (!accepted && !options?.wallets.length) ||
    !overview.data ||
    (!accepted && reading.isError) ||
    overview.isError
  )
    return null;
  const accounts = overview.data;
  const chosen =
    accepted ??
    options?.wallets.find((w) => w.walletId === selected) ??
    options?.wallets[0];
  const terms = accepted ?? options;
  if (!terms || !chosen) return null;
  const code = (id: string) =>
    accounts.currencies.find((c) => c.id === id)?.code ?? id;
  const wallet = (id: string) => accounts.wallets.find((w) => w.id === id);
  async function pay() {
    if (submitting.current || disabled) return;
    if (!chosen) return;
    submitting.current = true;
    setPending(true);
    setError("");
    try {
      if (!accepted) {
        const quote = await api.walletCommand({
          id: subjectId,
          data: {
            operation: "preparePayment",
            walletId: chosen.walletId,
            orderId,
            currencyId,
          },
        });
        setAccepted(quote);
        return;
      }
      retry.current ??= {
        walletId: accepted.walletId,
        quoteId: accepted.quoteId,
        operationKey: crypto.randomUUID(),
      };
      const result = await api.walletCommand({
        id: subjectId,
        data: { operation: "pay", orderId, currencyId, ...retry.current },
      });
      setPayment(result);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : ru
            ? "Не удалось оплатить."
            : "Payment failed.",
      );
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }
  return (
    <details className="rounded-md border p-4 text-sm">
      <summary className="cursor-pointer font-semibold">
        {ru ? "С кошелька" : "Pay from wallet"} · {terms.storeTitle}
      </summary>
      <div className="mt-4 grid gap-3">
        <Select
          ui="shadcn"
          aria-label={ru ? "Счёт оплаты" : "Payment account"}
          value={chosen.walletId}
          disabled={pending || Boolean(accepted)}
          onValueChange={setSelected}
          options={(options?.wallets ?? [chosen]).map((w) => ({
            value: w.walletId,
            label: wallet(w.walletId)?.title || w.walletId,
          }))}
        />
        <dl className="grid gap-1">
          <div>
            {ru ? "Доступно" : "Available"} ·{" "}
            {wallet(chosen.walletId)?.balances.find(
              (b) => b.currencyId === currencyId,
            )?.available ?? "—"}{" "}
            {code(currencyId)}
          </div>
          <div>
            {ru ? "Сумма заказа" : "Order total"} · {terms.amount}{" "}
            {code(currencyId)}
          </div>
          {chosen.fees.map((fee, i) => (
            <div key={i}>
              {ru ? "Комиссия" : "Fee"} {fee.amount} {code(fee.currencyId)} ·{" "}
              {fee.payer === "sender"
                ? ru
                  ? "платит покупатель"
                  : "paid by buyer"
                : ru
                  ? "платит магазин"
                  : "paid by store"}{" "}
              · {ru ? "получатель" : "recipient"} {fee.recipientWalletId}
            </div>
          ))}
          {!chosen.fees.length && <div>{ru ? "Без комиссии" : "No fee"}</div>}
          <div>
            {ru ? "Магазину поступит" : "Store receives"} · {chosen.netCredit}{" "}
            {code(currencyId)}
          </div>
          <div className="font-semibold">
            {ru ? "Итого спишется" : "Total debit"} · {chosen.totalDebit}{" "}
            {code(currencyId)}
          </div>
        </dl>
        {accepted && (
          <p>
            {ru ? "Условия действуют до" : "Terms valid until"}{" "}
            {new Date(accepted.expiresAt).toLocaleTimeString(language)}
          </p>
        )}
        {error && (
          <p role="alert" className="break-words text-destructive">
            {error}
          </p>
        )}
        <button
          type="button"
          className="min-h-11 w-fit rounded-md bg-[#173b26] px-4 font-semibold text-white disabled:opacity-45"
          disabled={pending || disabled}
          onClick={() => void pay()}
        >
          {retry.current && error
            ? ru
              ? "Проверить оплату"
              : "Retry payment"
            : accepted
              ? ru
                ? "Подтвердить оплату"
                : "Confirm payment"
              : ru
                ? "Получить условия оплаты"
                : "Review payment terms"}
        </button>
        {(accepted || error) && (
          <button
            type="button"
            className="w-fit rounded-md border px-3 py-2"
            disabled={pending}
            onClick={() => {
              retry.current = null;
              setAccepted(null);
              setError("");
              void reading.refetch();
            }}
          >
            {ru ? "Обновить условия" : "Refresh terms"}
          </button>
        )}
      </div>
    </details>
  );
}
