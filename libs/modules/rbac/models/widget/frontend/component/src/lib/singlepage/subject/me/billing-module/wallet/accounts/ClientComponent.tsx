"use client";
import { Button } from "@sps/shared-ui-shadcn/button";
import { useState } from "react";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils/currency-amount";
import { Component as Frames } from "@sps/rbac/relations/widgets-to-website-builder-module-widgets/frontend/component";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { api } from "@sps/rbac/models/subject/sdk/client";
import type { IPresentationSlots } from "@sps/website-builder/models/widget/frontend/component";
import { Icon, Select } from "@sps/ui-adapter";
import { WalletReceipt } from "./WalletReceipt";
import { WalletOperation } from "./WalletOperation";
import { RateSources } from "./RateSources";
import { AccountPolicy } from "./AccountPolicy";
import type { IComponentPropsExtended } from "./interface";

const action =
  "inline-flex w-fit min-h-11 items-center gap-2 rounded-md px-4 text-sm font-semibold disabled:opacity-45";
export function Component({ data, language = "en" }: IComponentPropsExtended) {
  return (
    <Subject
      variant="authentication-me-default"
      isServer={false}
      unauthenticatedRedirectHref={`/${language}/rbac/subject/authentication/email-and-password`}
    >
      {({ data: subject, authenticated }) =>
        subject && authenticated ? (
          <Accounts
            key={subject.id}
            widgetId={data.id}
            subjectId={subject.id}
            language={language}
          />
        ) : null
      }
    </Subject>
  );
}

function Accounts({
  subjectId,
  widgetId,
  language,
}: {
  subjectId: string;
  widgetId: string;
  language: string;
}) {
  const reading = api.walletAccounts({ id: subjectId }),
    data = reading.data;
  const [selected, setSelected] = useState(""),
    [selectedCurrency, setCurrency] = useState(""),
    [detail, setDetail] = useState("");
  const wallet =
    data?.wallets.find((w) => w.id === selected) ??
    data?.wallets.find((w) => w.primary) ??
    data?.wallets[0];
  const [historyPages, setHistoryPages] = useState<string[]>([]);
  const history = api.walletRead({
    id: subjectId,
    data: {
      operation: "history",
      walletId: wallet?.id ?? "",
      before: historyPages.at(-1),
      limit: 10,
    },
    enabled: Boolean(wallet),
  });
  const balance =
    wallet?.balances.find((b) => b.currencyId === selectedCurrency) ??
    wallet?.balances[0];
  const currency = data?.currencies.find((c) => c.id === balance?.currencyId);
  const ru = language === "ru";
  const amount = (value: string) => formatCurrencyAmount(value, language);
  const code = (id: string) =>
    data?.currencies.find((c) => c.id === id)?.code ?? id;
  const receipts =
    history.data?.items ??
    (historyPages.length || history.isError
      ? []
      : (data?.receipts.filter(
          (r) => wallet && r.walletIds.includes(wallet.id),
        ) ?? []));
  const receipt =
    receipts.find((r) => r.id === detail) ??
    data?.receipts.find(
      (r) => r.id === detail && wallet && r.walletIds.includes(wallet.id),
    );
  const bankOffers =
    data?.offers.filter((o) => wallet?.bank?.id === o.storeId) ?? [];
  const offers = bankOffers.filter(
    (o) =>
      o.pairId &&
      (o.baseCurrencyId === balance?.currencyId ||
        o.quoteCurrencyId === balance?.currencyId),
  );
  const tradable = offers.filter(
    (o) =>
      (o.baseCurrencyId === balance?.currencyId ? o.bid : o.ask) &&
      wallet?.balances.some(
        (b) =>
          b.currencyId ===
          (o.baseCurrencyId === balance?.currencyId
            ? o.quoteCurrencyId
            : o.baseCurrencyId),
      ),
  );
  const transfers = bankOffers.filter(
    (o) => !o.pairId && o.baseCurrencyId === balance?.currencyId,
  );
  const name = (kind: string) =>
    ({
      transfer: ru ? "Перевод" : "Transfer",
      exchange: ru ? "Обмен" : "Exchange",
      pay: ru ? "Оплата" : "Payment",
      refund: ru ? "Возврат" : "Refund",
    })[kind] ?? kind;
  let slots: IPresentationSlots | undefined;
  if (wallet && data && !reading.isError)
    slots = {
      walletAccounts: {
        selector: (
          <Select
            ui="shadcn"
            aria-label={ru ? "Счёт" : "Account"}
            value={wallet.id}
            className="w-fit rounded-md bg-white"
            onValueChange={(v) => {
              setSelected(v);
              setHistoryPages([]);
              setCurrency("");
              setDetail("");
            }}
            options={data.wallets.map((w) => ({ value: w.id, label: w.title }))}
          />
        ),
        balance: (
          <>
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Icon name="bank" className="size-5" />
              {wallet.bank?.title ??
                (ru ? "Без обслуживающего банка" : "No servicing bank")}
            </p>
            <p className="mt-5 text-sm text-[#415733]">
              {ru ? "Доступно" : "Available"} · {currency?.code}
            </p>
            <p className="my-1 break-words text-[clamp(2rem,4.7vw,4.3rem)] font-semibold leading-[1.12] tracking-[-0.06em] tabular-nums">
              {balance ? amount(balance.available) : "—"} {currency?.code}
            </p>
            {balance && (
              <p className="text-sm text-[#415733]">
                {ru ? "На счёте" : "Balance"} {amount(balance.total)}{" "}
                {currency?.code} · {ru ? "В резерве" : "Held"}{" "}
                {amount(balance.held)} {currency?.code}
              </p>
            )}
            <div className="mt-auto flex flex-wrap gap-2 pt-5">
              <Button
                variant="ghost"
                type="button"
                className={action + " bg-[#173b26] text-white"}
                disabled={!transfers.length}
                onClick={() => setDetail("transfer")}
              >
                <Icon name="paper-plane-tilt" className="size-5" />
                {ru ? "Перевести" : "Transfer"}
              </Button>
              <Button
                variant="ghost"
                type="button"
                className={action + " bg-white text-[#203722]"}
                disabled={!tradable.length}
                onClick={() => setDetail("exchange")}
              >
                <Icon name="currency-circle-dollar" className="size-5" />
                {ru ? "Обменять" : "Exchange"}
              </Button>
            </div>
            {(!wallet.bank || !transfers.length || !tradable.length) && (
              <p className="mt-3 text-sm">
                {!wallet.bank
                  ? ru
                    ? "Для перевода подключите обслуживание счёта."
                    : "Connect a servicing bank to transfer funds."
                  : !transfers.length
                    ? ru
                      ? "Для этой валюты нет тарифа на перевод."
                      : "No transfer tariff is available for this currency."
                    : ru
                      ? "Для этой валюты нет предложения обмена."
                      : "No exchange offer is available for this currency."}
              </p>
            )}
          </>
        ),
        currencies: wallet.balances.map((b) => (
          <Button
            variant="ghost"
            type="button"
            key={b.currencyId}
            aria-pressed={balance?.currencyId === b.currencyId}
            onClick={() => {
              setCurrency(b.currencyId);
              setDetail("");
            }}
            className="flex w-full justify-start items-center gap-3 rounded-md px-2 py-2.5 text-left hover:bg-[#f5f7f1] aria-pressed:bg-[#f0f5e8]"
          >
            <span className="min-w-0 flex-1">
              <strong className="block text-sm">{code(b.currencyId)}</strong>
              <span className="block text-xs text-[#58645d]">
                {data.currencies.find((c) => c.id === b.currencyId)?.title}
              </span>
            </span>
            <strong className="text-sm tabular-nums">
              {amount(b.available)}
            </strong>
          </Button>
        )),
        history: (
          <>
            {receipts.length ? (
              receipts.map((r) => (
                <Button
                  variant="ghost"
                  type="button"
                  key={r.id}
                  onClick={() => setDetail(r.id)}
                  className="flex min-h-12 w-full px-0 whitespace-normal items-center justify-between gap-3 border-b border-[#e8ebe4] py-3 text-left text-sm last:border-0"
                >
                  <span>
                    <strong>{name(r.kind)}</strong>
                    <small className="block">
                      {new Date(r.createdAt).toLocaleDateString(language)}
                    </small>
                  </span>
                  <span className="text-right">
                    {r.movements
                      .filter((m) => m.walletId === wallet.id)
                      .map((m, i) => (
                        <span key={i} className="block">
                          {amount(m.amount)} {code(m.currencyId)}
                        </span>
                      ))}
                  </span>
                </Button>
              ))
            ) : (
              <p className="py-4 text-sm">
                {ru ? "Операций пока нет." : "No activity yet."}
              </p>
            )}
            <div className="flex flex-wrap gap-2 text-sm">
              {historyPages.length > 0 && (
                <Button
                  variant="ghost"
                  className="w-fit rounded-md border px-3 py-2"
                  onClick={() => {
                    setHistoryPages(historyPages.slice(0, -1));
                    setDetail("");
                  }}
                >
                  {ru ? "Назад" : "Back"}
                </Button>
              )}
              {history.data?.nextCursor && (
                <Button
                  variant="ghost"
                  className="w-fit rounded-md border px-3 py-2"
                  onClick={() => {
                    setHistoryPages([
                      ...historyPages,
                      history.data!.nextCursor!,
                    ]);
                    setDetail("");
                  }}
                >
                  {ru ? "Предыдущие операции" : "Older activity"}
                </Button>
              )}
            </div>
          </>
        ),
        offers: offers.length ? (
          offers.map((o) => (
            <article key={o.id} className="space-y-2 py-3 text-sm">
              <p>
                {o.storeTitle} · {code(o.baseCurrencyId)} /{" "}
                {code(o.quoteCurrencyId)}
              </p>
              <div className="grid grid-cols-2 divide-x rounded-xl bg-[#f4f6ef] py-3 text-center">
                <div>
                  {ru ? "Банк покупает" : "Bank buys"}
                  <strong className="block text-lg">
                    {o.bid ? amount(o.bid) : "—"}
                  </strong>
                </div>
                <div>
                  {ru ? "Банк продаёт" : "Bank sells"}
                  <strong className="block text-lg">
                    {o.ask ? amount(o.ask) : "—"}
                  </strong>
                </div>
              </div>
              <p className="break-all text-xs">
                {ru ? "Цена за 1" : "Price per 1"} {code(o.baseCurrencyId)} ·{" "}
                {ru ? "Версия" : "Version"} {o.versionId}
              </p>
            </article>
          ))
        ) : (
          <p className="py-4 text-sm">
            {ru ? "Предложений банка пока нет." : "No bank offers yet."}
          </p>
        ),
        operation: detail && (
          <div className="space-y-3">
            <Button
              variant="ghost"
              type="button"
              className="float-right w-fit rounded-md bg-[#f0f3ed] p-2"
              aria-label={ru ? "Закрыть детали" : "Close details"}
              onClick={() => setDetail("")}
            >
              <Icon name="x" className="size-5" />
            </Button>
            {receipt ? (
              <WalletReceipt
                receipt={receipt}
                language={language}
                currencyCode={code}
                bankTitle={
                  bankOffers.find((o) => o.storeId === receipt.storeId)
                    ?.storeTitle ?? receipt.storeId
                }
              />
            ) : detail !== "transfer" && detail !== "exchange" ? (
              <p role="status">
                {history.isFetching
                  ? ru
                    ? "Загружаем квитанцию…"
                    : "Loading receipt…"
                  : ru
                    ? "Квитанция недоступна."
                    : "Receipt unavailable."}
              </p>
            ) : (
              balance && (
                <WalletOperation
                  key={wallet.id + balance.currencyId + detail}
                  subjectId={subjectId}
                  wallet={wallet}
                  wallets={data.wallets}
                  currencyId={balance.currencyId}
                  kind={detail}
                  language={language}
                  currencies={data.currencies}
                  offers={detail === "exchange" ? tradable : transfers}
                  onSuccess={() => {
                    setHistoryPages([]);
                    void reading.refetch();
                    if (!historyPages.length) void history.refetch();
                  }}
                  onReceipt={setDetail}
                />
              )
            )}
          </div>
        ),
      },
    };
  return (
    <Frames
      isServer={false}
      variant="find"
      apiProps={{
        params: {
          filters: {
            and: [{ column: "widgetId", method: "eq", value: widgetId }],
          },
        },
      }}
    >
      {({ data: frames }) =>
        frames?.length === 1 ? (
          <Frames
            isServer={false}
            variant="default"
            language={language}
            dataSource="props"
            data={frames[0]}
            slots={slots}
          >
            {reading.isError ? (
              <p role="alert">
                {ru
                  ? "Не удалось загрузить счета."
                  : "Could not load accounts."}{" "}
                <Button
                  variant="ghost"
                  type="button"
                  className="underline"
                  onClick={() => void reading.refetch()}
                >
                  {ru ? "Повторить" : "Retry"}
                </Button>
              </p>
            ) : !data ? (
              <p role="status">
                {ru ? "Загружаем счета…" : "Loading accounts…"}
              </p>
            ) : (
              <>
                <AccountPolicy
                  key={wallet?.id ?? subjectId}
                  wallet={wallet}
                  subjectId={subjectId}
                  currencies={data.currencies}
                  servicingBanks={data.servicingBanks ?? []}
                  language={language}
                  onSuccess={() => void reading.refetch()}
                />
                {data.canManageRateSources && (
                  <RateSources
                    subjectId={subjectId}
                    currencies={data.currencies}
                    language={language}
                  />
                )}
              </>
            )}
          </Frames>
        ) : (
          <p role="status">
            {ru
              ? "Раздел счетов недоступен."
              : "The accounts section is unavailable."}
          </p>
        )
      }
    </Frames>
  );
}
