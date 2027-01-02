"use client";
import { TableEmptyState } from "@sps/shared-ui-shadcn/table";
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

const WalletRow = memo(function WalletRow({
  language,
  wallet,
  currencies,
}: IWalletRowProps) {
  const bank =
    wallet.bank?.title ??
    (language === "ru" ? "Без обслуживающего банка" : "No servicing bank");
  return (
    <tr
      className="relative transition-colors hover:bg-muted/60 focus-within:bg-muted/60 active:bg-muted motion-reduce:transition-none has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-ring"
      data-module="billing"
      data-model="wallet"
      data-id={wallet.id}
      data-variant={variant}
    >
      <th scope="row" className="py-4 ps-5 pe-2 text-start font-normal">
        <Link
          href={walletHref({ language, walletId: wallet.id })}
          className="flex min-h-11 w-full items-center gap-3 rounded-xl text-start after:absolute after:inset-0 focus-visible:outline-none"
        >
          <span className="hidden size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground sm:flex">
            <Wallet aria-hidden className="size-5" />
          </span>
          <span className="grid min-w-0 gap-1">
            <strong className="break-words font-semibold">
              {wallet.title}
            </strong>
            <span className="text-xs text-muted-foreground">
              •••• {wallet.id.slice(-4)}
            </span>
            <span className="text-xs text-muted-foreground sm:hidden">
              {bank}
            </span>
          </span>
        </Link>
      </th>
      <td className="hidden px-2 text-muted-foreground sm:table-cell">
        {bank}
      </td>
      <td className="py-4 ps-2 pe-5 text-end font-medium tabular-nums">
        <div className="pointer-events-none flex items-center justify-end gap-2">
          <span className="grid min-w-0 gap-1">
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
                  {formatCurrencyAmount(balance.available, language)}&nbsp;
                  {code}
                </span>
              );
            })}
          </span>
          <ChevronRight
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground"
          />
        </div>
      </td>
    </tr>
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
          className="min-h-11 w-fit gap-2 rounded-xl font-semibold"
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
      className={
        accounts.length
          ? "min-w-0 overflow-hidden rounded-2xl border border-border bg-card [overflow-wrap:anywhere]"
          : "min-w-0"
      }
    >
      {accounts.length ? (
        <table
          className="w-full table-fixed text-start text-sm"
          aria-label={ru ? "Список счетов" : "Accounts"}
        >
          <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
            <tr>
              <th
                scope="col"
                className="w-1/2 px-5 py-3 text-start font-medium sm:w-2/5"
              >
                {ru ? "Счёт" : "Account"}
              </th>
              <th
                scope="col"
                className="hidden px-2 py-3 text-start font-medium sm:table-cell"
              >
                {ru ? "Банк" : "Bank"}
              </th>
              <th
                scope="col"
                className="pe-12 ps-2 py-3 text-end font-medium sm:w-1/3"
              >
                {ru ? "Доступно" : "Available"}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {accounts.map((wallet) => (
              <WalletRow
                key={wallet.id}
                wallet={wallet}
                language={language}
                currencies={overview.currencies}
              />
            ))}
          </tbody>
        </table>
      ) : (
        <TableEmptyState
          icon={<Wallet />}
          title={ru ? "Счетов пока нет" : "No accounts yet"}
          description={
            ru
              ? "Создайте счёт и выберите валюты для операций."
              : "Create an account and choose which currencies to use."
          }
        />
      )}
    </section>
  );
}
