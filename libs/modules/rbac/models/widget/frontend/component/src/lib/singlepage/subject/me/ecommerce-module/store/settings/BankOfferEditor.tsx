"use client";
import { useState } from "react";
import { Select } from "@sps/ui-adapter";
import { api } from "@sps/rbac/models/subject/sdk/client";
import type { IWalletOverview } from "@sps/rbac/models/subject/sdk/model";
const input = "h-11 w-full rounded-md border px-3";
export function BankOfferEditor({
  subjectId,
  storeId,
  language,
  currencies,
}: {
  subjectId: string;
  storeId: string;
  language: string;
  currencies: IWalletOverview["currencies"];
}) {
  const ru = language === "ru";
  const [id, setId] = useState(""),
    [pair, setPair] = useState(""),
    [currency, setCurrency] = useState(currencies[0]?.id ?? "");
  const [kind, setKind] = useState("transfer"),
    [bid, setBid] = useState(""),
    [ask, setAsk] = useState("");
  const [feeKind, setFeeKind] = useState("none"),
    [value, setValue] = useState(""),
    [basis, setBasis] = useState("source"),
    [payer, setPayer] = useState("sender"),
    [recipient, setRecipient] = useState(""),
    [refundable, setRefundable] = useState(false);
  const [seconds, setSeconds] = useState("60"),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const offerId = id.trim();
  const history = api.walletRead({
    id: subjectId,
    data: { operation: "priceHistory", storeId, offerId },
    enabled: /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(offerId),
  });
  const choice = (
    label: string,
    v: string,
    change: (v: string) => void,
    items: string[][],
  ) => (
    <label className="grid gap-1 text-sm">
      {label}
      <Select
        ui="shadcn"
        value={v}
        aria-label={label}
        onValueChange={change}
        options={items.map(([value, label]) => ({ value, label }))}
      />
    </label>
  );
  const decimal = (s: string) => s.trim().replace(",", ".");
  async function publish() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const saved = await api.walletCommand({
        id: subjectId,
        data: {
          operation: "publish",
          storeId,
          offerId,
          ...(kind === "exchange"
            ? {
                pairId: pair.trim(),
                bid: decimal(bid) || null,
                ask: decimal(ask) || null,
              }
            : { currencyId: currency }),
          quoteSeconds: Number(seconds),
          fees:
            feeKind === "none"
              ? []
              : [
                  {
                    kind: feeKind === "fixed" ? "fixed" : "percentage",
                    value: decimal(value),
                    basis: basis === "source" ? "source" : "target",
                    payer: payer === "sender" ? "sender" : "recipient",
                    refundable,
                    ...(recipient.trim()
                      ? { recipientStoreId: recipient.trim() }
                      : {}),
                  },
                ],
        },
      });
      setMessage(
        (ru ? "Опубликована версия " : "Published version ") + saved.id,
      );
      void history.refetch();
    } catch (e) {
      setMessage(
        e instanceof Error
          ? e.message
          : ru
            ? "Не удалось опубликовать."
            : "Publication failed.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="rounded-md border p-4">
      <summary className="cursor-pointer font-semibold">
        {ru ? "Предложения и тарифы банка" : "Bank offers and tariffs"}
      </summary>
      <form
        className="mt-4 grid gap-3 text-sm sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          void publish();
        }}
      >
        <label>
          {ru ? "ID товарного предложения (SKU)" : "Product offer ID (SKU)"}
          <input
            className={input}
            value={id}
            required
            onChange={(e) => setId(e.target.value)}
          />
        </label>
        {choice(ru ? "Услуга" : "Service", kind, setKind, [
          ["transfer", ru ? "Перевод" : "Transfer"],
          ["exchange", ru ? "Обмен" : "Exchange"],
        ])}
        {kind === "exchange" ? (
          <>
            <label>
              {ru ? "ID валютной пары" : "Currency pair ID"}
              <input
                required
                className={input}
                value={pair}
                onChange={(e) => setPair(e.target.value)}
              />
            </label>
            <label>
              {ru ? "Банк покупает" : "Bank buys"}
              <input
                className={input}
                inputMode="decimal"
                value={bid}
                onChange={(e) => setBid(e.target.value)}
              />
            </label>
            <label>
              {ru ? "Банк продаёт" : "Bank sells"}
              <input
                className={input}
                inputMode="decimal"
                value={ask}
                onChange={(e) => setAsk(e.target.value)}
              />
            </label>
          </>
        ) : (
          choice(
            ru ? "Валюта перевода" : "Transfer currency",
            currency,
            setCurrency,
            currencies.map((c) => [c.id, c.code]),
          )
        )}
        <label>
          {ru ? "Срок котировки, секунд" : "Quote validity, seconds"}
          <input
            className={input}
            required
            type="number"
            min="1"
            value={seconds}
            onChange={(e) => setSeconds(e.target.value)}
          />
        </label>
        {choice(ru ? "Цена услуги" : "Service price", feeKind, setFeeKind, [
          ["none", ru ? "Без комиссии" : "No fee"],
          ["fixed", ru ? "Фиксированная сумма" : "Fixed amount"],
          ["percentage", ru ? "Процент" : "Percentage"],
        ])}
        {feeKind !== "none" && (
          <>
            <label>
              {feeKind === "fixed"
                ? ru
                  ? "Сумма комиссии"
                  : "Fee amount"
                : ru
                  ? "Ставка, %"
                  : "Rate, %"}
              <input
                className={input}
                required
                inputMode="decimal"
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            </label>
            {choice(ru ? "База расчёта" : "Fee basis", basis, setBasis, [
              ["source", ru ? "Сумма списания" : "Debit amount"],
              ["target", ru ? "Сумма зачисления" : "Credit amount"],
            ])}
            {choice(ru ? "Плательщик" : "Fee payer", payer, setPayer, [
              ["sender", ru ? "Отправитель" : "Sender"],
              ["recipient", ru ? "Получатель" : "Recipient"],
            ])}
            <label>
              {ru
                ? "ID магазина — получателя комиссии"
                : "Fee recipient store ID"}
              <input
                placeholder={ru ? "Текущий магазин" : "Current store"}
                className={input}
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={refundable}
                onChange={(e) => setRefundable(e.target.checked)}
              />{" "}
              {ru
                ? "Возвращать комиссию при возврате"
                : "Refund the fee on returns"}
            </label>
          </>
        )}
        <button
          className="min-h-11 w-fit rounded-md bg-[#173b26] px-4 font-semibold text-white"
          disabled={busy}
        >
          {ru ? "Опубликовать условия" : "Publish terms"}
        </button>
      </form>
      {message && (
        <p role="status" className="mt-2 break-all text-sm">
          {message}
        </p>
      )}
      {history.data?.length ? (
        <div className="mt-4 space-y-2">
          <h3 className="font-semibold">
            {ru ? "История цен" : "Price history"}
          </h3>
          {history.data.map((o) => (
            <p key={o.versionId} className="break-words text-sm">
              {o.startsAt && new Date(o.startsAt).toLocaleString(language)} –{" "}
              {o.endsAt
                ? new Date(o.endsAt).toLocaleString(language)
                : ru
                  ? "сейчас"
                  : "now"}{" "}
              · {o.bid ?? "—"} / {o.ask ?? "—"} · {o.versionId}
            </p>
          ))}
        </div>
      ) : null}
    </details>
  );
}
