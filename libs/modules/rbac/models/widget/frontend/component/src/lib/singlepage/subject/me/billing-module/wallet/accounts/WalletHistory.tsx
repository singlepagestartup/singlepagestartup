"use client";
import { memo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronRight,
  Clock3,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@sps/shared-ui-shadcn/button";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import {
  walletHref,
  type IAccountReceipt,
  type IAccountWallet,
  type IWalletOverview,
} from "@sps/rbac/models/subject/sdk/model";
import { variant } from "./interface";
import { WalletTransaction } from "./WalletTransaction";

interface IHistoryProps {
  subjectId: string;
  walletTitle: string;
  bank: IAccountWallet["bank"];
  offers?: IWalletOverview["offers"];
  language: string;
  walletId: string;
  storeId?: string;
  currencies: IWalletOverview["currencies"];
  transactionId?: string;
  view: "transactions" | "exchange";
}

function receiptLabel(receipt: IAccountReceipt, ru: boolean) {
  const { kind, status } = receipt;
  if (kind === "reserve") {
    switch (status) {
      case "held":
        return ru ? "Резерв открыт" : "Active hold";
      case "settled":
        return ru ? "Резерв закрыт" : "Settled hold";
      case "released":
        return ru ? "Резерв снят" : "Released hold";
      default:
        return ru ? "Резерв" : "Hold";
    }
  }
  return (
    {
      deposit: ru ? "Пополнение счёта" : "Deposit",
      checkout: ru ? "Оплата заказа" : "Order payment",
      transfer: ru ? "Перевод" : "Transfer",
      exchange: ru ? "Обмен" : "Exchange",
      pay: ru ? "Оплата" : "Payment",
      refund: ru ? "Возврат" : "Refund",
    }[kind] ?? kind
  );
}

function transactionDisplay(
  receipt: IAccountReceipt,
  walletId: string,
  ru: boolean,
) {
  const totals = receipt.totals?.filter((line) => line.walletId === walletId);
  const changes = totals?.length
    ? totals.map((line) => ({ currencyId: line.currencyId, amount: line.net }))
    : receipt.movements.filter((line) => line.walletId === walletId);
  return { changes, totals, label: receiptLabel(receipt, ru) };
}

interface IRowProps extends Pick<
  IHistoryProps,
  "language" | "walletId" | "storeId" | "currencies"
> {
  receipt: IAccountReceipt;
}

const HistoryRow = memo(function HistoryRow({
  language,
  storeId,
  walletId,
  receipt,
  currencies,
}: IRowProps) {
  const ru = language === "ru";
  const code = (id: string) => currencies.find((c) => c.id === id)?.code ?? id;
  const amount = (value: string) => formatCurrencyAmount(value, language);
  const hold = receipt.reservationAmounts?.find(
    (line) => line.walletId === walletId,
  );
  const { changes, label } = transactionDisplay(receipt, walletId, ru);
  const Icon = hold
    ? Clock3
    : receipt.kind === "exchange" || changes.length !== 1
      ? ArrowLeftRight
      : changes[0].amount.startsWith("-")
        ? ArrowUpRight
        : ArrowDownLeft;
  return (
    <li>
      <Link
        href={walletHref({
          language,
          storeId,
          walletId,
          transactionId: receipt.id,
        })}
        prefetch={false}
        data-module="billing"
        data-model="transaction"
        data-id={receipt.id}
        data-variant={variant}
        className="grid min-w-0 grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_1rem] items-center gap-x-2 rounded-xl px-2 py-4 text-sm transition-colors hover:bg-muted/60 active:bg-muted motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.8fr)_1rem] sm:gap-x-5 sm:px-4"
      >
        <span className="flex min-w-0 items-center gap-3">
          <span className="hidden size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground sm:flex">
            <Icon aria-hidden className="size-4" />
          </span>
          <strong className="break-words font-medium">{label}</strong>
        </span>
        <time
          className="row-start-2 text-xs text-muted-foreground sm:row-start-auto sm:text-sm"
          dateTime={receipt.createdAt}
        >
          {new Date(receipt.createdAt).toLocaleString(language, {
            dateStyle: "medium",
            timeStyle: "short",
          })}
        </time>
        <span className="col-start-2 row-span-2 row-start-1 break-words text-right font-medium tabular-nums sm:col-start-3 sm:row-span-1">
          {hold && (
            <span className="block">
              {hold.advance && (ru ? "Аванс · " : "Advance · ")}
              {amount(hold.amount)} {code(hold.currencyId)}
            </span>
          )}
          {changes.map((m, i) => (
            <span key={m.currencyId + "-" + i} className="block">
              {amount(m.amount)} {code(m.currencyId)}
            </span>
          ))}
        </span>
        <ChevronRight
          aria-hidden
          className="col-start-3 row-span-2 row-start-1 size-4 text-muted-foreground sm:col-start-4 sm:row-span-1"
        />
      </Link>
    </li>
  );
});

export function WalletHistory({
  subjectId,
  walletTitle,
  bank,
  offers,
  language,
  storeId,
  walletId,
  currencies,
  view,
  transactionId,
}: IHistoryProps) {
  const ru = language === "ru";
  const [pages, setPages] = useState<string[]>([]);
  const params = {
    limit: transactionId ? 1 : 10,
    ...(pages.length ? { before: pages.at(-1) } : {}),
    ...(transactionId ? { transactionId } : {}),
    ...(view === "exchange" ? { kind: "exchange" as const } : {}),
  };
  const request = { id: subjectId, billingModuleWalletId: walletId, params };
  const personal = subjectApi.billingModuleWalletFindByIdHistory({
    ...request,
    enabled: !storeId,
  });
  const company =
    subjectApi.ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdHistory({
      ...request,
      ecommerceModuleStoreId: storeId ?? "",
      enabled: Boolean(storeId),
    });
  const history = storeId ? company : personal;
  const items = history.data?.items ?? [];
  const receipt = items.find((r) => r.id === transactionId);
  const next = history.data?.nextCursor;
  const denied = [401, 403].includes(
    (history.error as { status?: number })?.status ?? 0,
  );
  const title =
    view === "exchange"
      ? ru
        ? "История обменов"
        : "Exchange history"
      : ru
        ? "Транзакции"
        : "Transactions";
  return (
    <section
      aria-label={title}
      className="min-w-0 rounded-2xl border border-border bg-card p-5"
    >
      {!transactionId && (
        <h2 className="mb-3 text-xl font-semibold">{title}</h2>
      )}
      {history.isError || denied ? (
        <p role="alert">
          {denied
            ? ru
              ? "Доступ к истории счёта запрещён."
              : "Access denied to the account history."
            : ru
              ? "Не удалось загрузить историю."
              : "Could not load account history."}
        </p>
      ) : history.isPending ? (
        <p role="status">
          {ru ? "Загружаем транзакции…" : "Loading transactions…"}
        </p>
      ) : transactionId ? (
        receipt ? (
          <WalletTransaction
            receipt={receipt}
            walletId={walletId}
            language={language}
            {...transactionDisplay(receipt, walletId, ru)}
            walletTitle={walletTitle}
            bankTitle={
              receipt.storeTitle ??
              (receipt.storeId === bank?.id
                ? bank?.title
                : offers?.find((row) => row.storeId === receipt.storeId)
                    ?.storeTitle)
            }
            currencyCode={(id) =>
              currencies.find((c) => c.id === id)?.code ?? id
            }
          />
        ) : (
          <p role="alert">
            {ru ? "Транзакция недоступна." : "Transaction unavailable."}
          </p>
        )
      ) : (
        <>
          {items.length ? (
            <ul className="divide-y">
              {items.map((item) => (
                <HistoryRow
                  key={item.id}
                  language={language}
                  walletId={walletId}
                  storeId={storeId}
                  currencies={currencies}
                  receipt={item}
                />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              {view === "exchange"
                ? ru
                  ? "Обменов пока нет."
                  : "No exchanges yet."
                : ru
                  ? "Операций пока нет."
                  : "No activity yet."}
            </p>
          )}
          {(pages.length > 0 || next) && (
            <div className="mt-4 flex flex-wrap gap-2">
              {pages.length > 0 && (
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => setPages((p) => p.slice(0, -1))}
                >
                  {ru ? "Назад" : "Back"}
                </Button>
              )}
              {next && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPages((p) => [...p, next])}
                >
                  {ru ? "Предыдущие операции" : "Older activity"}
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
