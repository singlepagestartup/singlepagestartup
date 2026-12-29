import { Button } from "@sps/shared-ui-shadcn/button";
import { Checkbox } from "@sps/shared-ui-shadcn/checkbox";
import { useId, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@sps/shared-ui-shadcn/select/primitives";

function SettlementPreview({
  internal = true,
  operator = false,
  paidBuyer = false,
  revokeSource = false,
}: {
  internal?: boolean;
  operator?: boolean;
  paidBuyer?: boolean;
  revokeSource?: boolean;
}) {
  const [method, setMethod] = useState(
      paidBuyer || revokeSource ? "wallet" : "external",
    ),
    [paid, setPaid] = useState(paidBuyer);
  const [revoked, setRevoked] = useState(false);
  const [viewer, setViewer] = useState(paidBuyer ? "buyer" : "seller");
  const [service, setService] = useState("direct");
  const [payer, setPayer] = useState("sender");
  const [refundable, setRefundable] = useState(false);
  const refundableId = useId();
  const [refund, setRefund] = useState("20"),
    [returned, setReturned] = useState(0n);
  const [error, setError] = useState(""),
    [version, setVersion] = useState(1);
  const [kind, setKind] = useState("fixed"),
    [value, setValue] = useState("2"),
    [basis, setBasis] = useState("source");
  const [history, setHistory] = useState<
      { label: string; refundable: boolean }[]
    >([]),
    [wallet, setWallet] = useState("store");
  const parse = (v: string) => {
    const m = /^(\d+)(?:[,.](\d{1,2}))?$/.exec(v);
    return m ? BigInt(m[1]) * 100n + BigInt((m[2] ?? "").padEnd(2, "0")) : -1n;
  };
  const money = (v: bigint) =>
    `${v / 100n},${String(v % 100n).padStart(2, "0")} ₽`;
  const fee = method === "wallet" && service !== "direct" ? 200n : 0n;
  const debit = 10000n + (service === "buyer" ? fee : 0n);
  const credit = 10000n - (service === "seller" ? fee : 0n);
  const button =
    "min-h-11 w-fit rounded-md bg-[#173b26] px-4 text-sm font-semibold text-white";
  const input = "h-11 w-full rounded-md border px-3";
  function choice(
    label: string,
    current: string,
    change: (v: string) => void,
    items: string[][],
  ) {
    return (
      <label className="grid gap-1 text-sm">
        {label}
        <Select value={current} onValueChange={change}>
          <SelectTrigger aria-label={label} className="rounded-md">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="bg-white">
            {items.map(([id, text]) => (
              <SelectItem key={id} value={id}>
                {text}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
    );
  }
  return (
    <main className="min-h-screen bg-[#f5f7f2] px-4 py-8 text-[#192a21]">
      <section className="mx-auto grid max-w-xl gap-4 rounded-2xl border bg-white p-5">
        <h1 className="text-2xl font-semibold">
          {operator ? "Банковские услуги магазина" : "Заказ № 410 · 100,00 ₽"}
        </h1>
        {operator ? (
          <>
            {choice("Расчётный кошелёк", wallet, setWallet, [
              ["store", "Выручка магазина"],
              ["reserve", "Резерв магазина"],
            ])}
            <p>Услуга TRANSFER-RUB · версия {version}</p>
            {choice("Цена услуги", kind, setKind, [
              ["fixed", "Фиксированная сумма"],
              ["percentage", "Процент"],
            ])}
            {choice("База расчёта", basis, setBasis, [
              ["source", "Сумма списания"],
              ["target", "Сумма зачисления"],
            ])}
            <label className="grid gap-1">
              {kind === "fixed" ? "Сумма комиссии, ₽" : "Ставка, %"}
              <input
                className={input}
                inputMode="decimal"
                value={value}
                onChange={(e) => {
                  setValue(e.target.value);
                  setError("");
                }}
              />
            </label>
            {choice("Плательщик комиссии", payer, setPayer, [
              ["sender", "Отправитель"],
              ["recipient", "Получатель"],
            ])}
            <p>Получатель комиссии · Банк А</p>
            <div className="flex items-center gap-2">
              <Checkbox
                id={refundableId}
                checked={refundable}
                onCheckedChange={(checked) => setRefundable(checked === true)}
              />
              <label htmlFor={refundableId} className="cursor-pointer py-2">
                Возвращать комиссию при возврате
              </label>
            </div>
            {parse(value) >= 0n && (
              <p>Комиссия за операцию на 100 ₽ · {money(parse(value))}</p>
            )}
            <Button
              variant="ghost"
              type="button"
              className={button}
              onClick={() => {
                if (
                  parse(value) < 0n ||
                  (kind === "percentage" && parse(value) > 10000n)
                ) {
                  setError("Проверьте ставку комиссии.");
                  return;
                }
                setVersion(version + 1);
                setHistory([
                  ...history,
                  {
                    label: `Версия ${version + 1} · ${value} ${kind === "fixed" ? "₽" : "%"}`,
                    refundable,
                  },
                ]);
                setError("");
              }}
            >
              Опубликовать условия
            </Button>
            {history.map((v) => (
              <div key={v.label}>
                <p>{v.label}</p>
                <p>
                  {v.refundable
                    ? "Комиссия возвращается"
                    : "Комиссия не возвращается"}
                </p>
              </div>
            ))}
          </>
        ) : paid ? (
          <>
            {choice("Кабинет", viewer, setViewer, [
              ["buyer", "Покупатель"],
              ["seller", "Продавец"],
            ])}
            <p>Магазин «Бумага» · оплата проведена</p>
            <p>
              Квитанция № 4101 ·{" "}
              {method === "wallet" ? "С кошелька" : "Внешний провайдер"}
            </p>
            <p>
              Списано {money(debit)} · Зачислено {money(credit)} · Возвращено{" "}
              {money(returned)}
            </p>
            {fee > 0n && (
              <p>Банковская комиссия {money(fee)} · удержана банком</p>
            )}
            <p>Осталось к возврату {money(10000n - returned)}</p>
            {viewer === "seller" && method === "wallet" && (
              <>
                <label className="grid gap-1">
                  Сумма возврата
                  <input
                    className={input}
                    inputMode="decimal"
                    value={refund}
                    onChange={(e) => {
                      setRefund(e.target.value);
                      setError("");
                    }}
                  />
                </label>
                <Button
                  variant="ghost"
                  className={button}
                  onClick={() => {
                    const amount = parse(refund);
                    if (amount <= 0n || amount > 10000n - returned) {
                      setError(
                        "Сумма превышает доступный остаток или указана неверно.",
                      );
                      return;
                    }
                    setReturned(returned + amount);
                    setError("");
                  }}
                >
                  Вернуть часть оплаты
                </Button>
              </>
            )}
          </>
        ) : (
          <>
            <p>Магазин «Бумага»</p>
            {choice("Способ оплаты", method, setMethod, [
              ["external", "Банковская карта"],
              ...(internal ? [["wallet", "С кошелька"]] : []),
            ])}
            {method === "wallet" && (
              <>
                {choice("Счёт", wallet, setWallet, [
                  ...(revoked
                    ? []
                    : [
                        [
                          "store",
                          revokeSource
                            ? "Выручка · Бумага · 7402"
                            : "Личный счёт · 4821",
                        ],
                      ]),
                  ["reserve", "Резерв · 2064"],
                ])}
                <p>Доступно {wallet === "store" ? "150,00" : "40,00"} ₽</p>
                {choice("Банковская услуга", service, setService, [
                  ["direct", "Прямая оплата"],
                  ["buyer", "PAY-SENDER · 2 ₽ с покупателя"],
                  ["seller", "PAY-STORE · 2 ₽ с магазина"],
                ])}
                <p>Товары 100,00 ₽ · Банковская комиссия {money(fee)}</p>
                {fee > 0n && <p>Получатель комиссии · Банк А</p>}
                <p>Магазину поступит {money(credit)}</p>
                {revokeSource && !revoked && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setRevoked(true);
                      setWallet("reserve");
                      setService("direct");
                      setError("Счёт магазина больше недоступен.");
                    }}
                  >
                    Отозвать доступ
                  </Button>
                )}
              </>
            )}
            <p>Итого к оплате {money(debit)}</p>
            <Button
              variant="ghost"
              className={button}
              onClick={() => {
                if (method === "wallet" && wallet === "reserve") {
                  setError("На счёте недостаточно средств.");
                  return;
                }
                setPaid(true);
                setError("");
              }}
            >
              Оплатить
            </Button>
          </>
        )}
        {error && (
          <p role="alert" className="text-red-800">
            {error}
          </p>
        )}
      </section>
    </main>
  );
}
const meta = {
  id: "modules-ecommerce-order-wallet-settlement",
  title:
    "Modules/Ecommerce/Order/Singlepage/checkout-payment-default/Оплата и возврат",
  component: SettlementPreview,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof SettlementPreview>;
export default meta;
export const Internal: StoryObj<typeof meta> = {
  name: "Оплата с кошелька и частичный возврат",
};
export const ExternalOnly: StoryObj<typeof meta> = {
  name: "Только внешний провайдер",
  args: { internal: false },
};
export const Operator: StoryObj<typeof meta> = {
  name: "Настройки оператора",
  args: { operator: true },
};

export const BuyerReceipt: StoryObj<typeof meta> = {
  name: "Квитанция в кабинете покупателя",
  args: { paidBuyer: true },
};

export const SourceRevoked: StoryObj<typeof meta> = {
  name: "Отзыв доступа к счёту магазина",
  args: { revokeSource: true },
};
