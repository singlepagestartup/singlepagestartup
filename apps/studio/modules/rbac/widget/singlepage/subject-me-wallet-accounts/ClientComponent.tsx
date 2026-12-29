"use client";

import { Button } from "@sps/shared-ui-shadcn/button";
import { useState } from "react";
import type { IComponentProps } from "./interface";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";

import { AccountSelect } from "../subject-me-profile-settings/AccountSelect";
import { AccountOperationPreview } from "./AccountOperationPreview";
import { Component as SharedIcon } from "../../../../shared/icon";

const offer = {
  bank: "Банк А",
  id: "24",
  bidKopecks: 9000n,
  askKopecks: 9100n,
};

function rubles(kopecks: bigint) {
  return `${kopecks / 100n},${String(kopecks % 100n).padStart(2, "0")} ₽`;
}

const openingBalances = [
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
const openingHistory = [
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

const field =
  "flex items-center justify-between gap-4 border-b border-[#e8ebe4] py-3 last:border-0";
const actionButton =
  "inline-flex w-fit min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-45 sm:px-5";

export function Component({
  variant = "subject-me-wallet-accounts",
  scenario,
}: IComponentProps) {
  const negative = scenario === "negative-balance";
  const store =
    scenario &&
    !negative &&
    scenario !== "bid-only" &&
    scenario !== "lost-response";
  const [unavailable, setUnavailable] = useState(scenario === "access-denied");
  const [account, setAccount] = useState(store ? "store" : "personal");
  const [currency, setCurrency] = useState(negative ? "USD" : "RUB");
  const [detail, setDetail] = useState<string | null>(
    scenario === "access-revoked" ? "transfer" : null,
  );
  const served = account !== "reserve";
  const singleSide = scenario === "bid-only";
  const [balances, setBalances] = useState(() =>
    negative
      ? openingBalances.map((balance) => {
          const total =
            balance.code === "USD"
              ? -1000n
              : balance.code === "RUB"
                ? -123n
                : -30n;
          const held = balance.code === "USD" ? 2000n : 0n;
          return {
            ...balance,
            available: localizedMinor(total - held),
            total: localizedMinor(total),
            reserved: localizedMinor(held),
          };
        })
      : openingBalances,
  );
  const [history, setHistory] = useState<
    {
      id: string;
      name: string;
      detail: string;
      icon: (typeof openingHistory)[number]["icon"];
      debit: string;
      credit: string;
      fee: string;
      bank: string;
    }[]
  >(
    negative
      ? [
          {
            id: "0419",
            name: "Учётная проводка",
            detail: "Списание · сегодня, 13:15",
            icon: "paper-plane-tilt",
            debit: "−110,00 $",
            credit: "110,00 $",
            fee: "0,00 $",
            bank: "Бухгалтерия",
          },
          ...openingHistory,
        ]
      : [...openingHistory],
  );
  function localizedMinor(amount: bigint) {
    const magnitude = amount < 0n ? -amount : amount;
    return (
      (amount < 0n ? "−" : "") +
      (magnitude / 100n).toLocaleString("ru-RU") +
      "," +
      String(magnitude % 100n).padStart(2, "0")
    );
  }
  function parseBalance(s: string) {
    return BigInt(s.replace("−", "-").replace(/\s/g, "").replace(",", ""));
  }
  const active = served
    ? balances.find((item) => item.code === currency)!
    : balances[0];
  const receipt = history.find((item) => item.id === detail);
  const isExchange = detail === "exchange";
  const actionsAvailable =
    served && (active.code === "USD" || (active.code === "RUB" && !singleSide));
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
    <div
      data-module="rbac"
      data-model="widget"
      data-variant={variant}
      data-ds-block="rbac.widget.subject-me-wallet-accounts"
    >
      <WebsiteBuilderModuleWidget
        variant="content-wallet-accounts"
        userName={scenario === "second-owner" ? "Борис К." : "Анна К."}
        notice={
          unavailable && <p role="alert">Доступ к счёту магазина закрыт.</p>
        }
        selector={
          !unavailable && (
            <>
              <AccountSelect
                aria-label="Счёт"
                className="h-11 w-fit gap-3 rounded-md border-[#dce2d8] bg-white"
                value={account}
                onValueChange={chooseAccount}
                options={
                  store
                    ? [{ value: "store", label: "Выручка · Бумага · 7402" }]
                    : [
                        { value: "personal", label: "Личный счёт · 4821" },
                        { value: "reserve", label: "Резервный счёт · 2064" },
                      ]
                }
              />
            </>
          )
        }
        balance={
          <>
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
              <Button
                variant="ghost"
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
              </Button>
              <Button
                variant="ghost"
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
              </Button>
            </div>
            {!served && (
              <p className="mt-3 text-sm">
                Для перевода подключите обслуживание счёта.
              </p>
            )}
            {served && !actionsAvailable && (
              <p className="mt-3 text-sm">
                {singleSide && active.code === "RUB"
                  ? "Банк временно не продаёт USD."
                  : "У банка пока нет предложения обмена EUR."}
              </p>
            )}
          </>
        }
        currencies={
          <>
            {(served ? balances : balances.slice(0, 1)).map((item) => (
              <Button
                variant="ghost"
                key={item.code}
                type="button"
                aria-pressed={active.code === item.code}
                onClick={() => selectCurrency(item.code)}
                className="flex w-full justify-start items-center gap-3 rounded-md px-2 py-2.5 text-left hover:bg-[#f5f7f1] aria-pressed:bg-[#f0f5e8]"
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
              </Button>
            ))}
          </>
        }
        activity={
          <>
            {served ? (
              history.map((item) => (
                <Button
                  variant="ghost"
                  key={item.id}
                  type="button"
                  onClick={() => setDetail(item.id)}
                  className="flex w-full justify-start items-center gap-3 whitespace-normal px-0 border-b border-[#e8ebe4] py-3 text-left last:border-0 hover:bg-[#f6f8f3]"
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
                </Button>
              ))
            ) : (
              <p className="py-4 text-sm text-[#53645a]">
                На этом счёте пока нет переводов.
              </p>
            )}
          </>
        }
        offers={
          <>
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
                      {singleSide ? "—" : rubles(offer.askKopecks)}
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
          </>
        }
        operation={
          detail && (
            <>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-xl font-semibold">
                  {receipt
                    ? "Квитанция № " + receipt.id
                    : isExchange
                      ? "Котировка банка"
                      : "Условия перевода"}
                </h2>
                <Button
                  variant="ghost"
                  type="button"
                  aria-label="Закрыть детали"
                  className="w-fit rounded-md bg-[#f0f3ed] p-2"
                  onClick={() => setDetail(null)}
                >
                  <SharedIcon variant="phosphor" name="x" size={20} />
                </Button>
              </div>
              {!receipt && (
                <AccountOperationPreview
                  key={active.code + detail}
                  kind={isExchange ? "exchange" : "transfer"}
                  currency={active.code}
                  available={active.available}
                  confirmationError={
                    scenario === "history-only" && detail === "transfer"
                      ? "У вас нет права подтвердить перевод."
                      : undefined
                  }
                  revokeAccess={
                    scenario === "access-revoked"
                      ? () => {
                          setDetail(null);
                          setUnavailable(true);
                        }
                      : undefined
                  }
                  lostResponse={scenario === "lost-response"}
                  symbol={active.symbol}
                  onComplete={({
                    id,
                    debit,
                    credit,
                    creditCode,
                    purpose,
                    recipientName,
                    fee,
                  }) => {
                    setBalances((previous) =>
                      previous.map((b) => {
                        const delta =
                          (b.code === active.code ? -debit : 0n) +
                          (isExchange && b.code === creditCode ? credit : 0n);
                        return delta === 0n
                          ? b
                          : {
                              ...b,
                              available: localizedMinor(
                                parseBalance(b.available) + delta,
                              ),
                              total: localizedMinor(
                                parseBalance(b.total) + delta,
                              ),
                            };
                      }),
                    );
                    setHistory((previous) => [
                      {
                        id,
                        name: isExchange
                          ? `Обмен ${active.code} → ${creditCode}`
                          : recipientName,
                        detail: purpose || (isExchange ? "Обмен" : "Перевод"),
                        icon: isExchange
                          ? "currency-circle-dollar"
                          : "paper-plane-tilt",
                        debit: "−" + localizedMinor(debit) + " " + active.code,
                        credit: "+" + localizedMinor(credit) + " " + creditCode,
                        fee: localizedMinor(fee) + " " + active.code,
                        bank: offer.bank,
                      },
                      ...previous,
                    ]);
                  }}
                />
              )}
              {receipt && (
                <div className="mt-2 text-sm">
                  {[
                    ["Исполнитель", receipt.bank],
                    ["Списано", receipt.debit],
                    ["Поступило", receipt.credit],
                    ["Комиссия", receipt.fee],
                  ].map(([name, value]) => (
                    <div key={name} className={field}>
                      <span className="text-[#58645d]">{name}</span>
                      <strong>{value}</strong>
                    </div>
                  ))}
                </div>
              )}
            </>
          )
        }
      />
    </div>
  );
}
