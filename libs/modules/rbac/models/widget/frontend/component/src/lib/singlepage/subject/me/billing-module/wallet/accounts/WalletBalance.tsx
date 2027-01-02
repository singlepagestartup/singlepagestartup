"use client";
import Link from "next/link";
import { Button } from "@sps/shared-ui-shadcn/button";
import { DepositLink } from "./DepositLink";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import {
  walletHref,
  type IAccountWallet,
  type IStoreSettlementWallet,
  type IWalletOverview,
} from "@sps/rbac/models/subject/sdk/model";
import { variant } from "./interface";
import { storeAccountRoleLabels } from "../../../ecommerce-module/store/wallets/interface";

interface IProps {
  language: string;
  wallet: IAccountWallet;
  settlement?: IStoreSettlementWallet;
  currencies: IWalletOverview["currencies"];
  balance?: IAccountWallet["balances"][number];
  onCurrencyChange: (currencyId: string) => void;
}

export function WalletBalance({
  language,
  wallet,
  settlement,
  currencies,
  balance,
  onCurrencyChange,
}: IProps) {
  const ru = language === "ru";
  const location = {
    language,
    storeId: wallet.storeId,
    walletId: wallet.id,
    currencyId: balance?.currencyId,
  };
  const currency = currencies.find((row) => row.id === balance?.currencyId);
  const amount = (value: string) => formatCurrencyAmount(value, language);
  const assignment = settlement?.balances.find(
    (row) => row.currencyId === balance?.currencyId,
  );
  const purposes = {
    ...storeAccountRoleLabels[ru ? "ru" : "en"],
    revenue: ru
      ? "Поступления за заказы с баланса покупателей"
      : "Order payments from customer balances",
    "work-funding": ru
      ? "Списания за работу сотрудников"
      : "Charges for employee work",
  };
  const canDebit = !wallet.storeId || Boolean(assignment?.roles.length);
  const personal = !wallet.storeId && !wallet.workPayout && !settlement;
  const transferLabel = ru ? "Перевести" : "Transfer";
  return (
    <section
      aria-label={ru ? "Остаток счёта" : "Account balance"}
      className="min-w-0 rounded-2xl border border-border bg-card p-5"
    >
      {personal && (
        <h2 className="mb-5 text-sm font-semibold">
          {wallet.bank?.title ??
            (ru ? "Без обслуживающего банка" : "No servicing bank")}
        </h2>
      )}
      <div className="flex flex-wrap items-center justify-between gap-4">
        {balance && currency ? (
          <div className="min-w-0">
            {personal && (
              <p className="text-sm text-muted-foreground">
                {ru ? "Доступно" : "Available"}
              </p>
            )}
            <p className="my-2 break-words text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">
              {amount(balance.available)} {currency.code}
            </p>
            <p className="text-sm text-muted-foreground">
              {ru ? "На счёте" : "Balance"} {amount(balance.total)}{" "}
              {currency.code} · {ru ? "В резерве" : "Held"}{" "}
              {amount(balance.held)} {currency.code}
            </p>
          </div>
        ) : (
          <p>
            {ru ? "Нет валют для операций." : "No currencies for transactions."}
          </p>
        )}
        {wallet.bank ? (
          <div className="flex flex-wrap items-center gap-2">
            {personal && (
              <DepositLink language={language} walletId={wallet.id} />
            )}
            {balance &&
              currency &&
              (canDebit ? (
                <Button
                  asChild
                  className="min-h-11 w-fit rounded-xl font-semibold"
                  variant={personal ? "outline" : "default"}
                >
                  <Link href={walletHref({ ...location, section: "transfer" })}>
                    {transferLabel}
                  </Link>
                </Button>
              ) : (
                <Button
                  type="button"
                  className="min-h-11 w-fit rounded-xl font-semibold"
                  disabled
                >
                  {transferLabel}
                </Button>
              ))}
          </div>
        ) : (
          personal && (
            <p className="text-sm text-muted-foreground">
              {ru
                ? "Чтобы пополнить счёт, выберите банк в настройках счёта."
                : "Choose a bank in account settings to top up this account."}
            </p>
          )
        )}
      </div>
      {wallet.balances.length > 1 && (
        <div className="mt-5 grid gap-2 border-t pt-4 sm:grid-cols-2 lg:grid-cols-3">
          {wallet.balances.map((row) => {
            const item = currencies.find((c) => c.id === row.currencyId);
            if (!item) return null;
            return (
              <button
                type="button"
                key={row.currencyId}
                data-module="billing"
                data-model="currency"
                data-id={row.currencyId}
                data-variant={variant}
                aria-pressed={balance?.currencyId === row.currencyId}
                className="grid min-w-0 gap-2 rounded-xl p-3 text-start text-sm hover:bg-muted aria-pressed:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2"
                onClick={() => onCurrencyChange(row.currencyId)}
              >
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <strong>
                    {item.code}
                    {balance?.currencyId === row.currencyId && (
                      <span aria-hidden> ✓</span>
                    )}
                  </strong>{" "}
                  <span className="text-end font-medium tabular-nums">
                    {amount(row.available)}
                  </span>
                </span>
                {item.title && item.title !== item.code && (
                  <span className="text-xs text-muted-foreground">
                    {item.title}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
      {settlement && (
        <dl
          aria-label={ru ? "Назначения счёта" : "Account assignments"}
          className="mt-4 grid max-w-xl gap-2 border-t pt-4 text-sm"
        >
          {[...new Set(settlement.balances.flatMap((row) => row.roles))].map(
            (role) => (
              <div
                key={role}
                className="flex items-baseline justify-between gap-4"
              >
                <dt className="text-muted-foreground">{purposes[role]}</dt>
                <dd className="text-right font-medium">
                  {settlement.balances
                    .filter((row) => row.roles.includes(role))
                    .map((row) => row.code)
                    .join(", ")}
                </dd>
              </div>
            ),
          )}
        </dl>
      )}
      {wallet.bank && wallet.storeId && assignment && !canDebit && (
        <p className="mt-4 text-sm text-muted-foreground" role="status">
          {ru
            ? `Компания не назначила этот счёт для расчётов в ${assignment.code}. В этой валюте можно получить перевод по ID счёта.`
            : `This account has no company assignment in ${assignment.code}. You can receive a transfer in this currency by account ID.`}
        </p>
      )}
    </section>
  );
}
