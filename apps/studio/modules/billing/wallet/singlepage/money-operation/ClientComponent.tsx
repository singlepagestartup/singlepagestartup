"use client";

import { variant, type IComponentProps } from "./interface";
import { useEffect, useRef, useState, useId } from "react";
import { styles } from "../../shared/styles";

const button = styles.primary;
const input = styles.field;

function minor(value: string) {
  const match = /^(\d+)(?:[,.](\d{1,2}))?$/.exec(value.replace(/\s/g, ""));
  return match
    ? BigInt(match[1]) * 100n + BigInt((match[2] ?? "").padEnd(2, "0"))
    : 0n;
}
export function Component(props: IComponentProps) {
  const en = props.language === "en";
  const errorId = useId();
  const bank = props.bank ?? (en ? "Bank A" : "Банк А");
  const boris = en ? "Boris K." : "Борис К.";
  const usd = en ? "USD account" : "Счёт в USD";
  const available = minor(
    en ? props.available.replace(/,/g, "") : props.available,
  );
  function decimalAmount(value: bigint) {
    return (
      String(value / 100n) +
      (en ? "." : ",") +
      String(value % 100n).padStart(2, "0")
    );
  }
  function money(value: bigint, currency: string) {
    return decimalAmount(value) + " " + currency;
  }
  const exchange = props.kind === "exchange";
  const target = exchange
    ? props.currency === "USD"
      ? "RUB"
      : "USD"
    : props.currency;
  const [quantity, setQuantity] = useState(
    exchange ? "" : decimalAmount(10000n),
  );
  const [mode, setMode] = useState("debit");
  const [recipient, setRecipient] = useState("boris");
  const [purpose, setPurpose] = useState("");
  const [stage, setStage] = useState<"input" | "quote" | "expired" | "receipt">(
    "input",
  );
  const [expires, setExpires] = useState(0);
  const [refreshQuote, setRefreshQuote] = useState(false);
  const quoteButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!refreshQuote) return;
    const timer = setTimeout(() => quoteButton.current?.click(), 450);
    return () => clearTimeout(timer);
  }, [refreshQuote, quantity, mode, recipient, purpose]);
  const [error, setError] = useState("");
  const [committed, setCommitted] = useState(false);
  const [receiptId] = useState(() => crypto.randomUUID().slice(0, 8));
  const recipientCode = recipient === "boris" ? props.currency : "USD";
  const quantityMinor = minor(quantity);
  const fee = exchange ? 0n : 200n;
  const sellsUsd = props.currency === "USD";
  const rate = sellsUsd ? 90n : 91n;
  const debit =
    mode === "debit"
      ? quantityMinor
      : exchange
        ? sellsUsd
          ? (quantityMinor + rate - 1n) / rate
          : quantityMinor * rate
        : quantityMinor + fee;
  const credit =
    mode === "credit"
      ? quantityMinor
      : exchange
        ? sellsUsd
          ? quantityMinor * rate
          : (quantityMinor + rate / 2n) / rate
        : quantityMinor - fee;
  const exchangeError = (() => {
    if (!exchange || committed || !quantity.trim()) return "";
    if (quantityMinor <= 0n || credit <= 0n) {
      return en
        ? "Enter a positive amount with up to two decimal places."
        : "Введите положительную сумму с точностью до двух знаков.";
    }
    if (mode === "credit" && sellsUsd && quantityMinor % rate !== 0n) {
      return en
        ? "Choose a different amount to match the precision of the original currency."
        : "Такую сумму нельзя получить с точностью исходной валюты.";
    }
    if (debit > available) {
      return en
        ? "Your available balance is too low."
        : "На счёте недостаточно доступных средств.";
    }
    return "";
  })();

  function changeExchangeAmount(side: "debit" | "credit", value: string) {
    setMode(side);
    setQuantity(value);
    setExpires(Date.now() + 60_000);
    setError("");
  }

  function reset() {
    if (stage === "quote" || stage === "expired") setRefreshQuote(true);
    setStage("input");
    setError("");
  }
  function quote() {
    setRefreshQuote(false);
    if (recipientCode !== props.currency) {
      setError(
        en
          ? "The recipient account only accepts USD."
          : "Счёт получателя принимает только USD.",
      );
    } else if (!purpose.trim()) {
      setError(
        en
          ? "Enter the purpose of this transfer."
          : "Укажите основание перевода.",
      );
    } else if (quantityMinor <= 0n || credit <= 0n) {
      setError(
        en
          ? "Enter a positive amount that covers the fee."
          : "Укажите положительную сумму, достаточную для оплаты комиссии.",
      );
    } else if (debit > available) {
      setError(
        en
          ? "Your available balance is too low."
          : "На счёте недостаточно доступных средств.",
      );
    } else {
      setError("");
      setExpires(Date.now() + 60_000);
      setStage("quote");
    }
  }
  function confirm() {
    if (props.confirmationError) {
      setError(props.confirmationError);
      setStage("input");
      return;
    }
    if (!committed && Date.now() >= expires) {
      if (exchange) {
        setExpires(Date.now() + 60_000);
        setError(
          en
            ? "The rate has changed. Check both amounts before confirming."
            : "Курс обновлён. Проверьте суммы и подтвердите обмен.",
        );
        return;
      }
      setStage("expired");
      return;
    }
    if (!committed) {
      props.onComplete?.({
        id: receiptId,
        debit,
        credit,
        creditCode: target,
        purpose: exchange
          ? en
            ? "Currency exchange"
            : "Обмен валюты"
          : purpose,
        recipientName: recipient === "boris" ? boris : usd,
        fee,
      });
      setCommitted(true);
      if (props.lostResponse) {
        setError(
          en
            ? "The bank has not responded. Check the transaction you submitted."
            : "Ответ банка не получен. Проверьте уже отправленную операцию.",
        );
        return;
      }
    }
    setError("");
    setStage("receipt");
  }
  if (stage === "receipt") {
    return (
      <article
        data-module="billing"
        data-model="wallet"
        data-variant={variant}
        data-ds-block="billing.wallet.money-operation"
        aria-label={en ? "Receipt" : "Квитанция"}
        role="article"
        className="mt-4 space-y-2 text-sm"
      >
        <h3 className="font-semibold">
          {en ? "Receipt #" : "Квитанция № "}
          {receiptId}
        </h3>
        <p>
          {en ? "Processed by" : "Исполнил"} {bank}
        </p>
        <p>
          {en ? "Debited" : "Списано"} {money(debit, props.currency)} ·{" "}
          {en ? "Credited" : "Поступило"} {money(credit, target)}
        </p>
        <p>
          {en ? "Fee" : "Комиссия"} {money(fee, props.currency)}
        </p>
        {exchange && (
          <details>
            <summary className="min-h-11 w-fit cursor-pointer rounded-lg py-3 underline-offset-4 hover:underline active:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
              {en ? "Exchange order" : "Заказ на обмен"}
            </summary>
            <p>
              {bank} · USD/RUB · {en ? "version 24" : "версия 24"} · 1 USD ={" "}
              {money(rate * 100n, "RUB")}
            </p>
          </details>
        )}
      </article>
    );
  }
  if (exchange) {
    const canExchange = Boolean(quantity.trim()) && !exchangeError;
    return (
      <form
        data-module="billing"
        data-model="wallet"
        data-variant={variant}
        data-ds-block="billing.wallet.money-operation"
        className="mt-4 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (committed || canExchange) confirm();
        }}
      >
        <fieldset
          disabled={committed}
          className="grid min-w-0 gap-4 sm:grid-cols-2"
        >
          <label className="grid min-w-0 gap-2 text-sm font-medium">
            {en ? "You give," : "Вы отдаёте,"} {props.currency}
            <input
              inputMode="decimal"
              className={input}
              placeholder={decimalAmount(0n)}
              aria-invalid={Boolean(exchangeError)}
              aria-describedby={error || exchangeError ? errorId : undefined}
              maxLength={24}
              value={
                mode === "debit"
                  ? quantity
                  : canExchange
                    ? decimalAmount(debit)
                    : ""
              }
              onChange={(event) =>
                changeExchangeAmount("debit", event.target.value)
              }
            />
          </label>
          <label className="grid min-w-0 gap-2 text-sm font-medium">
            {en ? "You get," : "Вы получаете,"} {target}
            <input
              inputMode="decimal"
              className={input}
              placeholder={decimalAmount(0n)}
              aria-invalid={Boolean(exchangeError)}
              aria-describedby={error || exchangeError ? errorId : undefined}
              maxLength={24}
              value={
                mode === "credit"
                  ? quantity
                  : canExchange
                    ? decimalAmount(credit)
                    : ""
              }
              onChange={(event) =>
                changeExchangeAmount("credit", event.target.value)
              }
            />
          </label>
        </fieldset>
        <dl className="grid gap-2 text-sm">
          <div className="flex justify-between gap-3">
            <dt>{en ? "Rate" : "Курс"}</dt>
            <dd>1 USD = {money(rate * 100n, "RUB")}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt>{en ? "Fee" : "Комиссия"}</dt>
            <dd>{money(fee, props.currency)}</dd>
          </div>
        </dl>
        {(error || exchangeError) && (
          <p role="alert" id={errorId} className="text-sm text-destructive">
            {error || exchangeError}
          </p>
        )}
        <button
          type="submit"
          className={button}
          disabled={!committed && !canExchange}
        >
          {committed
            ? en
              ? "Check transaction"
              : "Проверить операцию"
            : en
              ? "Confirm exchange"
              : "Подтвердить обмен"}
        </button>
      </form>
    );
  }
  return (
    <form
      data-module="billing"
      data-model="wallet"
      data-variant={variant}
      data-ds-block="billing.wallet.money-operation"
      className="mt-4 space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (stage === "quote") confirm();
        else quote();
      }}
    >
      <fieldset
        disabled={committed}
        className="grid min-w-0 gap-4 sm:grid-cols-2"
      >
        <label className="grid min-w-0 gap-2 text-sm font-medium">
          {en ? "Recipient" : "Получатель"}
          <select
            className={input}
            value={recipient}
            onChange={(event) => {
              setRecipient(event.target.value);
              reset();
            }}
            aria-describedby={error ? errorId : undefined}
          >
            <option value="boris">{boris}</option>
            <option value="foreign">{usd}</option>
          </select>
        </label>
        <label className="grid min-w-0 gap-2 text-sm font-medium">
          {en ? "Amount mode" : "Сумма операции"}
          <select
            className={input}
            value={mode}
            onChange={(event) => {
              setMode(event.target.value);
              reset();
            }}
          >
            <option value="debit">
              {en ? "Debit exactly" : "Списать ровно"}
            </option>
            <option value="credit">
              {en ? "Receive exactly" : "Получить ровно"}
            </option>
          </select>
        </label>
        <label className="grid min-w-0 gap-2 text-sm font-medium">
          {en ? "Amount in" : "Сумма в"}{" "}
          {mode === "debit" ? props.currency : target}
          <input
            aria-label={en ? "Amount" : "Сумма"}
            aria-describedby={error ? errorId : undefined}
            maxLength={24}
            inputMode="decimal"
            className={input}
            value={quantity}
            onChange={(e) => {
              setQuantity(e.target.value);
              reset();
            }}
          />
        </label>
        <label className="grid min-w-0 gap-2 text-sm font-medium">
          {en ? "Purpose" : "Основание"}
          <input
            aria-describedby={error ? errorId : undefined}
            maxLength={256}
            className={input}
            value={purpose}
            onChange={(e) => {
              setPurpose(e.target.value);
              reset();
            }}
          />
        </label>
      </fieldset>
      {error && (
        <p role="alert" id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      )}
      {stage === "expired" && (
        <p role="alert">
          {en
            ? "This quote has expired. Get a new quote."
            : "Срок котировки истёк. Запросите новые условия."}
        </p>
      )}
      {stage === "quote" ? (
        <div className="space-y-3">
          <dl className="grid gap-2 rounded-xl bg-muted p-4 text-sm">
            {[
              [en ? "Bank for both accounts" : "Банк обоих счетов", bank],
              [
                en ? "Recipient" : "Получатель",
                recipient === "boris" ? boris : usd,
              ],
              [
                en ? "Amount before fee" : "Сумма до комиссии",
                money(credit, props.currency),
              ],
              [
                en ? "Amount mode" : "Режим ввода",
                mode === "debit"
                  ? en
                    ? "Debit exactly"
                    : "Списать ровно"
                  : en
                    ? "Receive exactly"
                    : "Получить ровно",
              ],
              [en ? "Purpose" : "Основание", purpose],
              [en ? "Debit" : "Спишется", money(debit, props.currency)],
              [en ? "Credit" : "Поступит", money(credit, target)],
              [en ? "Fee" : "Комиссия", money(fee, props.currency)],
              [
                en ? "Fee paid by" : "Плательщик комиссии",
                en ? "Sender" : "Отправитель",
              ],
              [en ? "Fee recipient" : "Получатель комиссии", bank],
              [
                en ? "Valid until" : "Действует до",
                new Date(expires).toLocaleTimeString(en ? "en-US" : "ru-RU"),
              ],
            ].map(([label, value]) => (
              <div
                key={label}
                className="flex items-start justify-between gap-3"
              >
                <dt>{label}</dt>
                <dd className="text-end font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <button type="submit" className={button}>
            {committed
              ? en
                ? "Check transaction"
                : "Проверить операцию"
              : en
                ? "Confirm"
                : "Подтвердить"}
          </button>

          {props.revokeAccess && (
            <button
              className={styles.danger}
              type="button"
              onClick={props.revokeAccess}
            >
              {en ? "Revoke access" : "Отозвать доступ"}
            </button>
          )}
        </div>
      ) : (
        <button type="submit" className={button} ref={quoteButton}>
          {en ? "Get quote" : "Получить котировку"}
        </button>
      )}
    </form>
  );
}
