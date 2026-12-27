import { Button } from "@sps/shared-ui-shadcn/button";
import { useEffect, useRef, useState } from "react";
import { AccountSelect } from "../subject-me-profile-settings/AccountSelect";

const button =
  "min-h-11 w-fit rounded-md bg-[#173b26] px-4 py-2 text-sm font-semibold text-white disabled:opacity-45";
const input =
  "h-11 w-full rounded-md border border-[#dce2d8] bg-white px-3 text-sm";
function minor(value: string) {
  const match = /^(\d+)(?:[,.](\d{1,2}))?$/.exec(value.replace(/\s/g, ""));
  return match
    ? BigInt(match[1]) * 100n + BigInt((match[2] ?? "").padEnd(2, "0"))
    : 0n;
}
function decimalAmount(value: bigint) {
  return `${value / 100n},${String(value % 100n).padStart(2, "0")}`;
}
function money(value: bigint, currency: string) {
  return `${decimalAmount(value)} ${currency}`;
}

export function AccountOperationPreview(props: {
  kind: "transfer" | "exchange";
  currency: string;
  symbol: string;
  available: string;
  lostResponse?: boolean;
  canConfirm?: boolean;
  revokeAccess?: () => void;
  onComplete?: (result: {
    id: string;
    debit: bigint;
    credit: bigint;
    creditCode: string;
    purpose: string;
    recipientName: string;
    fee: bigint;
  }) => void;
}) {
  const exchange = props.kind === "exchange";
  const target = exchange
    ? props.currency === "USD"
      ? "RUB"
      : "USD"
    : props.currency;
  const [quantity, setQuantity] = useState(exchange ? "" : "100,00");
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
      return "Введите положительную сумму с точностью до двух знаков.";
    }
    if (mode === "credit" && sellsUsd && quantityMinor % rate !== 0n) {
      return "Такую сумму нельзя получить с точностью исходной валюты.";
    }
    if (debit > minor(props.available)) {
      return "На счёте недостаточно доступных средств.";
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
      setError("Счёт получателя принимает только USD.");
    } else if (!purpose.trim()) {
      setError("Укажите основание перевода.");
    } else if (quantityMinor <= 0n || credit <= 0n) {
      setError("Укажите положительную сумму, достаточную для оплаты комиссии.");
    } else if (debit > minor(props.available)) {
      setError("На счёте недостаточно доступных средств.");
    } else {
      setError("");
      setExpires(Date.now() + 60_000);
      setStage("quote");
    }
  }
  function confirm() {
    if (props.canConfirm === false) return;
    if (!committed && Date.now() >= expires) {
      if (exchange) {
        setExpires(Date.now() + 60_000);
        setError("Курс обновлён. Проверьте суммы и подтвердите обмен.");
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
        purpose: exchange ? "Обмен валюты" : purpose,
        recipientName: recipient === "boris" ? "Борис К." : "Счёт в USD",
        fee,
      });
      setCommitted(true);
      if (props.lostResponse) {
        setError(
          "Ответ банка не получен. Проверьте уже отправленную операцию.",
        );
        return;
      }
    }
    setError("");
    setStage("receipt");
  }
  if (stage === "receipt") {
    return (
      <article aria-label="Квитанция" className="mt-4 space-y-2 text-sm">
        <h3 className="font-semibold">Квитанция № {receiptId}</h3>
        <p>Исполнил Банк А</p>
        <p>
          Списано {money(debit, props.currency)} · Поступило{" "}
          {money(credit, target)}
        </p>
        <p>Комиссия {money(fee, props.currency)}</p>
        {exchange && (
          <details>
            <summary className="cursor-pointer">Заказ на обмен</summary>
            <p>Банк А · USD/RUB · версия 24 · курс {rate},00 ₽ за 1 $</p>
          </details>
        )}
      </article>
    );
  }
  if (exchange) {
    const canExchange = Boolean(quantity.trim()) && !exchangeError;
    return (
      <form
        className="mt-4 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (committed || canExchange) confirm();
        }}
      >
        <fieldset disabled={committed} className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">
            Вы отдаёте, {props.currency}
            <input
              inputMode="decimal"
              className={input}
              placeholder="0,00"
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
          <label className="grid gap-1 text-sm">
            Вы получаете, {target}
            <input
              inputMode="decimal"
              className={input}
              placeholder="0,00"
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
            <dt>Курс</dt>
            <dd>1 USD = {rate.toString()},00 RUB</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt>Комиссия</dt>
            <dd>{money(fee, props.currency)}</dd>
          </div>
        </dl>
        {(error || exchangeError) && (
          <p role="alert" className="text-sm text-red-800">
            {error || exchangeError}
          </p>
        )}
        <Button
          variant="ghost"
          type="submit"
          className={button}
          disabled={!committed && !canExchange}
        >
          {committed ? "Проверить операцию" : "Подтвердить обмен"}
        </Button>
      </form>
    );
  }
  return (
    <div className="mt-4 space-y-4">
      <fieldset disabled={committed} className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">
          Получатель
          <AccountSelect
            aria-label="Получатель"
            value={recipient}
            onValueChange={(v) => {
              setRecipient(v);
              reset();
            }}
            options={[
              { value: "boris", label: "Борис К." },
              { value: "foreign", label: "Счёт в USD" },
            ]}
          />
        </label>
        <label className="grid gap-1 text-sm">
          Сумма операции
          <AccountSelect
            aria-label="Сумма операции"
            value={mode}
            onValueChange={(v) => {
              setMode(v);
              reset();
            }}
            options={[
              { value: "debit", label: "Списать ровно" },
              { value: "credit", label: "Получить ровно" },
            ]}
          />
        </label>
        <label className="grid gap-1 text-sm">
          Сумма в {mode === "debit" ? props.currency : target}
          <input
            aria-label="Сумма"
            inputMode="decimal"
            className={input}
            value={quantity}
            onChange={(e) => {
              setQuantity(e.target.value);
              reset();
            }}
          />
        </label>
        <label className="grid gap-1 text-sm">
          Основание
          <input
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
        <p role="alert" className="text-sm text-red-800">
          {error}
        </p>
      )}
      {stage === "expired" && (
        <p role="alert">Срок котировки истёк. Запросите новые условия.</p>
      )}
      {stage === "quote" ? (
        <div className="space-y-3">
          <dl className="grid gap-2 rounded-xl bg-[#f4f6ef] p-4 text-sm">
            {[
              ["Банк обоих счетов", "Банк А"],
              ["Получатель", recipient === "boris" ? "Борис К." : "Счёт в USD"],
              ["Сумма до комиссии", money(credit, props.currency)],
              [
                "Режим ввода",
                mode === "debit" ? "Списать ровно" : "Получить ровно",
              ],
              ["Основание", purpose],
              ["Спишется", money(debit, props.currency)],
              ["Поступит", money(credit, target)],
              ["Комиссия", money(fee, props.currency)],
              ["Плательщик комиссии", "Отправитель"],
              ["Получатель комиссии", "Банк А"],
              ["Действует до", new Date(expires).toLocaleTimeString("ru-RU")],
            ].map(([label, value]) => (
              <div
                key={label}
                className="flex items-start justify-between gap-3"
              >
                <dt>{label}</dt>
                <dd className="text-right font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <Button
            variant="ghost"
            type="button"
            className={button}
            disabled={props.canConfirm === false}
            onClick={confirm}
          >
            {committed ? "Проверить операцию" : "Подтвердить"}
          </Button>
          {props.canConfirm === false && (
            <p role="status">У вас нет права подтвердить перевод.</p>
          )}
          {props.revokeAccess && (
            <Button variant="ghost" type="button" onClick={props.revokeAccess}>
              Отозвать доступ
            </Button>
          )}
        </div>
      ) : (
        <Button
          variant="ghost"
          type="button"
          className={button}
          ref={quoteButton}
          onClick={quote}
        >
          Получить котировку
        </Button>
      )}
    </div>
  );
}
