import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";

import { Component as SharedIcon } from "../../../../shared/icon";

const offer = {
  bank: "Банк А",
  id: "24",
  bidKopecks: 9000n,
  askKopecks: 9100n,
};
const exampleUsd = 10n;

function rubles(kopecks: bigint) {
  return `${kopecks / 100n},${String(kopecks % 100n).padStart(2, "0")} ₽`;
}

const balances = [
  {
    code: "RUB",
    symbol: "₽",
    title: "Российский рубль",
    available: "126 480,50",
    reserved: "3 500,00",
    total: "129 980,50",
  },
  {
    code: "USD",
    symbol: "$",
    title: "Доллар США",
    available: "1 240,00",
    reserved: "0,00",
    total: "1 240,00",
  },
  {
    code: "EUR",
    symbol: "€",
    title: "Евро",
    available: "375,20",
    reserved: "0,00",
    total: "375,20",
  },
];
const history = [
  {
    id: "0418",
    name: "Борис К.",
    detail: "Перевод · сегодня, 12:40",
    icon: "paper-plane-tilt",
    debit: "−2 002,00 ₽",
    credit: "2 000,00 ₽",
    fee: "2,00 ₽",
    bank: "Банк А",
  },
  {
    id: "0417",
    name: "Обмен RUB → USD",
    detail: "Обмен · вчера, 16:15",
    icon: "currency-circle-dollar",
    debit: "−910,00 ₽",
    credit: "+10,00 $",
    fee: "0,00 ₽",
    bank: "Банк А",
  },
  {
    id: "0416",
    name: "Мария С.",
    detail: "Входящий перевод · вчера, 10:08",
    icon: "arrow-down",
    debit: "5 000,00 ₽",
    credit: "+5 000,00 ₽",
    fee: "0,00 ₽",
    bank: "Банк А",
  },
] as const;

const panel = "rounded-[24px] border border-[#e1e6dd] bg-white p-5 sm:p-6";
const field =
  "flex items-center justify-between gap-4 border-b border-[#e8ebe4] py-3 last:border-0";
const actionButton =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-45 sm:px-5";

function AccountsPreview() {
  const [account, setAccount] = useState("personal");
  const [currency, setCurrency] = useState("RUB");
  const [detail, setDetail] = useState<string | null>(null);
  const served = account === "personal";
  const active = served
    ? balances.find((item) => item.code === currency)!
    : balances[0];
  const receipt = history.find((item) => item.id === detail);
  const isExchange = detail === "exchange";
  const sellsDollars = active.code === "USD";
  const rate = sellsDollars ? offer.bidKopecks : offer.askKopecks;
  const rubAmount = rubles(rate * exampleUsd);
  const usdAmount = `${exampleUsd},00 $`;
  const actionsAvailable =
    served && (active.code === "USD" || active.code === "RUB");
  function chooseAccount(value: string) {
    setAccount(value);
    setCurrency("RUB");
    setDetail(null);
  }
  function selectCurrency(code: string) {
    setCurrency(code);
    setDetail(null);
  }
  return (
    <main
      lang="ru"
      className="min-h-screen bg-[#f5f7f2] font-default text-[#192a21] antialiased"
    >
      <header className="border-b border-[#dce2d8] bg-white">
        <div className="mx-auto flex min-h-16 max-w-[1216px] items-center justify-between gap-3 px-4 sm:px-8">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-[#d1fa6e]">
              <SharedIcon variant="phosphor" name="wallet" size={20} />
            </span>
            <span className="text-sm font-bold sm:text-base">
              Личный кабинет
            </span>
            <span className="ml-3 hidden border-l border-[#dce2d8] pl-5 text-sm text-[#53645a] sm:inline">
              Финансы
            </span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="hidden sm:inline">Анна К.</span>
            <span className="grid size-9 place-items-center rounded-full bg-[#e8eddf] text-xs font-bold">
              АК
            </span>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-[1216px] space-y-5 px-4 py-6 sm:px-8 sm:py-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-[34px] leading-none font-semibold tracking-[-0.055em] sm:text-[44px]">
            Счета и валюты
          </h1>
          <label className="flex w-fit items-center gap-2 rounded-full border border-[#dce2d8] bg-white px-3 py-2 text-sm font-medium">
            <SharedIcon variant="phosphor" name="wallet" size={20} />
            <select
              aria-label="Счёт"
              className="min-h-6 cursor-pointer bg-transparent pr-1"
              value={account}
              onChange={(event) => chooseAccount(event.target.value)}
            >
              <option value="personal">Личный счёт · 4821</option>
              <option value="reserve">Резервный счёт · 2064</option>
            </select>
          </label>
        </div>
        <div className="grid items-stretch gap-4 lg:grid-cols-[1.65fr_1fr]">
          <section
            aria-label="Остаток счёта"
            className="relative isolate flex min-h-[240px] flex-col overflow-hidden rounded-[26px] bg-[#d6f694] p-5 sm:min-h-[268px] sm:p-7"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-36 -top-32 -z-10 size-80 rounded-full border-[34px] border-[#b8df71] sm:-right-24 sm:-top-40 sm:size-96 sm:border-[44px]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-20 -top-20 -z-10 size-48 rounded-full border-[22px] border-[#c6e983] sm:-right-8 sm:-top-24 sm:size-64 sm:border-[32px]"
            />
            <p className="flex items-center gap-2 text-sm font-semibold">
              <SharedIcon variant="phosphor" name="bank" size={20} />
              {served ? offer.bank : "Без обслуживающего банка"}
            </p>
            <p className="mt-5 text-sm text-[#415733]">
              Доступно · {active.code}
            </p>
            <p className="my-1 text-[clamp(2rem,4.7vw,4.3rem)] leading-[1.12] font-semibold tracking-[-0.06em] tabular-nums">
              {served ? active.available : "400,00"} {active.symbol}
            </p>
            <p className="text-xs text-[#415733] sm:text-sm">
              На счёте {served ? active.total : "400,00"} {active.symbol} · В
              резерве {served ? active.reserved : "0,00"} {active.symbol}
            </p>
            <div className="mt-auto flex flex-wrap gap-2 pt-5">
              <button
                type="button"
                className={actionButton + " bg-[#173b26] text-white"}
                disabled={!served}
                onClick={() => setDetail("transfer")}
              >
                <SharedIcon
                  variant="phosphor"
                  name="paper-plane-tilt"
                  size={20}
                />
                Перевести
              </button>
              <button
                type="button"
                className={actionButton + " bg-white text-[#203722]"}
                disabled={!actionsAvailable}
                onClick={() => setDetail("exchange")}
              >
                <SharedIcon
                  variant="phosphor"
                  name="currency-circle-dollar"
                  size={20}
                />
                Обменять
              </button>
            </div>
            {!served && (
              <p className="mt-3 text-sm">
                Для перевода подключите обслуживание счёта.
              </p>
            )}
            {served && !actionsAvailable && (
              <p className="mt-3 text-sm">
                У банка пока нет предложения обмена EUR.
              </p>
            )}
          </section>
          <section className={panel} aria-label="Валюты счёта">
            <h2 className="mb-2 text-xl font-semibold tracking-tight">
              Валюты счёта
            </h2>
            {(served ? balances : balances.slice(0, 1)).map((item) => (
              <button
                key={item.code}
                type="button"
                aria-pressed={active.code === item.code}
                onClick={() => selectCurrency(item.code)}
                className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left hover:bg-[#f5f7f1] aria-pressed:bg-[#f0f5e8]"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#e0e8d5] text-lg font-semibold">
                  {item.symbol}
                </span>
                <span className="min-w-0 flex-1">
                  <strong className="block text-sm">{item.code}</strong>
                  <span className="block text-xs text-[#58645d]">
                    {item.title}
                  </span>
                </span>
                <span className="text-sm font-semibold tabular-nums">
                  {served ? item.available : "400,00"}
                </span>
              </button>
            ))}
          </section>
        </div>
        {detail && (
          <section
            aria-label="Детали операции"
            aria-live="polite"
            className={panel}
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-semibold">
                {receipt
                  ? "Квитанция № " + receipt.id
                  : isExchange
                    ? "Котировка банка"
                    : "Условия перевода"}
              </h2>
              <button
                type="button"
                aria-label="Закрыть детали"
                className="rounded-full bg-[#f0f3ed] p-2"
                onClick={() => setDetail(null)}
              >
                <SharedIcon variant="phosphor" name="x" size={20} />
              </button>
            </div>
            <div className="mt-2 text-sm">
              {(receipt
                ? [
                    ["Исполнитель", receipt.bank],
                    ["Списано", receipt.debit],
                    ["Поступило", receipt.credit],
                    ["Комиссия", receipt.fee],
                  ]
                : isExchange
                  ? [
                      ["Оператор", `${offer.bank} · USD/RUB`],
                      ["Версия предложения", offer.id],
                      ["Курс предложения", rubles(rate) + " за 1 $"],
                      ["Спишется", sellsDollars ? usdAmount : rubAmount],
                      ["Поступит", sellsDollars ? rubAmount : usdAmount],
                      ["Комиссия", "0,00 ₽"],
                    ]
                  : [
                      ["Банк обоих счетов", offer.bank],
                      ["Получатель", "Борис К."],
                      ["Списать ровно", "100,00 " + active.symbol],
                      ["Поступит", "100,00 " + active.symbol],
                      ["Комиссия", "0,00 " + active.symbol],
                    ]
              ).map(([name, value]) => (
                <div key={name} className={field}>
                  <span className="text-[#58645d]">{name}</span>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>
          </section>
        )}
        <div className="grid items-start gap-4 lg:grid-cols-[1.65fr_1fr]">
          <section className={panel} aria-label="Последние операции">
            <h2 className="mb-1 text-xl font-semibold tracking-tight">
              Последние операции
            </h2>
            {served ? (
              history.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setDetail(item.id)}
                  className="flex w-full items-center gap-3 border-b border-[#e8ebe4] py-3 text-left last:border-0 hover:bg-[#f6f8f3]"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#eef2e8]">
                    <SharedIcon variant="phosphor" name={item.icon} size={20} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong className="block text-sm">{item.name}</strong>
                    <span className="block text-xs text-[#58645d]">
                      {item.detail}
                    </span>
                  </span>
                  <span className="text-right text-sm font-semibold tabular-nums">
                    {item.id === "0416" ? item.credit : item.debit}
                    {item.id === "0417" && (
                      <span className="block text-xs text-[#426844]">
                        {item.credit}
                      </span>
                    )}
                  </span>
                </button>
              ))
            ) : (
              <p className="py-4 text-sm text-[#53645a]">
                На этом счёте пока нет переводов.
              </p>
            )}
          </section>
          <section className={panel} aria-label="Курсы банка">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold tracking-tight">
                Курсы банка
              </h2>
              <SharedIcon variant="phosphor" name="trend-up" size={20} />
            </div>
            {served ? (
              <>
                <p className="mt-1 text-sm text-[#58645d]">
                  {offer.bank} · USD / RUB
                </p>
                <div className="mt-4 grid grid-cols-2 divide-x divide-[#dfe5da] rounded-2xl bg-[#f4f6ef] py-3 text-center">
                  <div>
                    <p className="text-xs text-[#53645a]">Банк покупает</p>
                    <strong className="text-xl tabular-nums">
                      {rubles(offer.bidKopecks)}
                    </strong>
                  </div>
                  <div>
                    <p className="text-xs text-[#53645a]">Банк продаёт</p>
                    <strong className="text-xl tabular-nums">
                      {rubles(offer.askKopecks)}
                    </strong>
                  </div>
                </div>
                <p className="mt-3 text-xs text-[#58645d]">
                  Цена за 1 USD · версия {offer.id}
                </p>
              </>
            ) : (
              <p className="mt-4 text-sm text-[#58645d]">
                Предложение появится после подключения банка.
              </p>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

const meta = {
  title:
    "Modules/RBAC/Widget/Singlepage/subject-me-profile-settings/Счета и валюты",
  id: "modules-rbac-models-widget-singlepage-subject-me-wallets-preview",
  component: AccountsPreview,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof AccountsPreview>;

export default meta;
export const Overview: StoryObj<typeof meta> = { name: "Обзор счёта" };
