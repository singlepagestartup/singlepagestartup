"use client";
import { memo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Plus, Wallet } from "lucide-react";
import {
  Dialog,
  DialogTrigger,
  SettingsDialogContent,
  SettingsDialogHeader,
} from "@sps/shared-ui-shadcn/dialog";
import { Button } from "@sps/shared-ui-shadcn/button";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import {
  walletHref,
  type IAccountWallet,
  type IWalletOverview,
} from "@sps/rbac/models/subject/sdk/model";
import { useRouter } from "next/navigation";
import { variant } from "./interface";
import { AccountPolicy } from "./AccountPolicy";

interface IListProps {
  subjectId: string;
  language: string;
  overview: IWalletOverview;
  onRefresh: () => void;
}

interface IWalletRowProps extends Pick<IListProps, "language"> {
  wallet: IAccountWallet;
  currencies: IWalletOverview["currencies"];
}

const columns =
  "grid min-w-0 grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_1rem] items-center gap-x-2 px-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.8fr)_1rem] sm:gap-x-5 sm:px-6";

const WalletRow = memo(function WalletRow({
  language,
  wallet,
  currencies,
}: IWalletRowProps) {
  return (
    <li
      data-module="billing"
      data-model="wallet"
      data-id={wallet.id}
      data-variant={variant}
    >
      <Link
        href={walletHref({ language, walletId: wallet.id })}
        className={
          columns +
          " py-4 text-sm transition-colors hover:bg-muted/50 focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-ring"
        }
      >
        <span className="flex min-w-0 items-center gap-3">
          <span className="hidden size-10 shrink-0 items-center justify-center rounded-xl bg-muted sm:flex">
            <Wallet aria-hidden className="size-5" />
          </span>
          <span className="grid min-w-0 gap-1">
            <strong className="break-words font-semibold sm:text-base">
              {wallet.title}
            </strong>
            {wallet.bank && (
              <span className="break-words text-xs text-muted-foreground sm:hidden">
                {wallet.bank.title}
              </span>
            )}
          </span>
        </span>
        <span className="hidden break-words text-muted-foreground sm:block">
          {wallet.bank?.title ?? "—"}
        </span>
        <span className="grid min-w-0 gap-1 text-right tabular-nums">
          {!wallet.balances.length && "—"}
          {wallet.balances.map((balance) => {
            const currency = currencies.find(
              (row) => row.id === balance.currencyId,
            );
            const code =
              currency?.code ??
              ("code" in balance ? String(balance.code) : balance.currencyId);
            return (
              <span
                key={balance.currencyId}
                data-module="billing"
                data-model="currency"
                data-id={balance.currencyId}
                data-variant={variant}
                className="break-words font-medium"
              >
                {formatCurrencyAmount(balance.available, language)} {code}
              </span>
            );
          })}
        </span>
        <ChevronRight
          aria-hidden="true"
          className="size-4 text-muted-foreground"
        />
      </Link>
    </li>
  );
});

export function CreateWalletDialog({
  subjectId,
  language,
  overview,
  onRefresh,
}: IListProps) {
  const ru = language === "ru";
  const [creating, setCreating] = useState(false);
  const router = useRouter();
  const title = ru ? "Создать счёт" : "Create account";
  return (
    <Dialog open={creating} onOpenChange={setCreating}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant={overview.wallets.length ? "outline" : "default"}
          className="w-fit shrink-0 gap-1.5"
        >
          <Plus aria-hidden className="size-4" />
          {title}
        </Button>
      </DialogTrigger>
      <SettingsDialogContent
        className="sm:max-w-lg"
        closeLabel={ru ? "Закрыть" : "Close"}
      >
        <SettingsDialogHeader
          title={title}
          description={
            ru
              ? "Укажите название и выберите валюты счёта."
              : "Name the account and select its currencies."
          }
        />
        <AccountPolicy
          subjectId={subjectId}
          language={language}
          variant={variant}
          currencies={overview.currencies.filter(
            (c) => c.code.toUpperCase() !== "TOKEN",
          )}
          servicingBanks={overview.servicingBanks ?? []}
          onSuccess={(id) => {
            setCreating(false);
            onRefresh();
            if (id)
              router.push(
                walletHref({ language, walletId: id, section: "settings" }),
              );
          }}
        />
      </SettingsDialogContent>
    </Dialog>
  );
}

export function WalletList({
  language,
  overview,
}: Pick<IListProps, "language" | "overview">) {
  const ru = language === "ru";
  const accounts = overview.wallets;
  return (
    <section
      aria-label={ru ? "Список счетов" : "Accounts"}
      className="min-w-0 overflow-hidden rounded-2xl border bg-card"
    >
      {accounts.length ? (
        <>
          <div
            className={
              columns +
              " border-b bg-muted/50 py-3 text-xs font-medium text-muted-foreground"
            }
          >
            <span>{ru ? "Счёт" : "Account"}</span>
            <span className="hidden sm:block">{ru ? "Банк" : "Bank"}</span>
            <span className="text-right">{ru ? "Доступно" : "Available"}</span>
          </div>
          <ul className="divide-y">
            {accounts.map((wallet) => (
              <WalletRow
                key={wallet.id}
                wallet={wallet}
                language={language}
                currencies={overview.currencies}
              />
            ))}
          </ul>
        </>
      ) : (
        <p className="p-6 text-sm text-muted-foreground">
          {ru ? "Счетов пока нет." : "No accounts yet."}
        </p>
      )}
    </section>
  );
}
