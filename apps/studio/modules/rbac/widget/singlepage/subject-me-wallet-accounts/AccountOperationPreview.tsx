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
function money(value: bigint, currency: string) {
  return `${value / 100n},${String(value % 100n).padStart(2, "0")} ${currency}`;
}

export function AccountOperationPreview(props: {
  kind: "transfer" | "exchange";
  currency: string;
  symbol: string;
  available: string;
  lostResponse?: boolean;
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
  const [quantity, setQuantity] = useState("100,00");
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
          : ((2n * quantityMinor - 1n) * rate + 1n) / 2n
        : quantityMinor + fee;
  const credit =
    mode === "credit"
      ? quantityMinor
      : exchange
        ? sellsUsd
          ? quantityMinor * rate
          : (quantityMinor + rate / 2n) / rate
        : quantityMinor - fee;
  function reset() {
    if (stage === "quote" || stage === "expired") setRefreshQuote(true);
    setStage("input");
    setError("");
  }
  function quote() {
    setRefreshQuote(false);
    if (
      exchange &&
      mode === "credit" &&
      sellsUsd &&
      quantityMinor % rate !== 0n
    ) {
      setError("Такую сумму нельзя получить с точностью исходной валюты.");
    } else if (!exchange && recipientCode !== props.currency) {
      setError("Счёт получателя принимает только USD.");
    } else if (!exchange && !purpose.trim()) {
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
    if (!committed && Date.now() >= expires) {
      setStage("expired");
      return;
    }
    if (!committed) {
      props.onComplete?.({
        id: receiptId,
        debit,
        credit,
        creditCode: target,
        purpose,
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
  return (
    <div className="mt-4 space-y-4">
      <fieldset disabled={committed} className="grid gap-3 sm:grid-cols-2">
        {!exchange && (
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
        )}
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
        {!exchange && (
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
        )}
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
              [exchange ? "Оператор" : "Банк обоих счетов", "Банк А"],
              ...(exchange
                ? [
                    ["Предложение", "USD/RUB · версия 24"],
                    ["Курс предложения", rate + ",00 ₽ за 1 $"],
                  ]
                : [
                    [
                      "Получатель",
                      recipient === "boris" ? "Борис К." : "Счёт в USD",
                    ],
                  ]),
              [
                "Сумма до комиссии",
                money(exchange ? debit : credit, props.currency),
              ],
              [
                "Режим ввода",
                mode === "debit" ? "Списать ровно" : "Получить ровно",
              ],
              ["Основание", exchange ? "Обмен валюты" : purpose],
              ["Спишется", money(debit, props.currency)],
              ["Поступит", money(credit, target)],
              ["Комиссия", money(fee, props.currency)],
              ...(!exchange
                ? [
                    ["Плательщик комиссии", "Отправитель"],
                    ["Получатель комиссии", "Банк А"],
                  ]
                : []),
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
            onClick={confirm}
          >
            {committed ? "Проверить операцию" : "Подтвердить"}
          </Button>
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
