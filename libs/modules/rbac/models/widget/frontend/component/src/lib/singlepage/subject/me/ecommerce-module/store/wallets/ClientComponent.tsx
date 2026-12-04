"use client";

import Link from "next/link";
import { memo } from "react";
import { api } from "@sps/rbac/models/subject/sdk/client";
import type { IStoreSettlementWallet } from "@sps/rbac/models/subject/sdk/model";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import {
  primaryClass,
  secondaryClass,
  storeList,
} from "../../../../../subject-me-crm-module-store-workspace/primitives";
import { StoreSection, type IStoreSectionContentProps } from "../StoreSection";
import { StoreSectionStatus } from "../StoreSectionStatus";
import { storeSectionHref } from "../paths";

interface IWalletRowProps {
  wallet: IStoreSettlementWallet;
  storeId: string;
  language: string;
}

const StoreWalletRow = memo(function StoreWalletRow({
  wallet,
  storeId,
  language,
}: IWalletRowProps) {
  const ru = language === "ru";
  const roleLabels = {
    revenue: ru ? "Выручка магазина" : "Sales revenue",
    "work-funding": ru ? "Выплаты исполнителям" : "Agent payouts",
  };
  return (
    <li className="space-y-3 rounded-xl border border-border bg-card p-4 sm:p-5">
      <div>
        <h3 className="break-words text-lg font-semibold">
          {wallet.title || (ru ? "Кошелёк магазина" : "Store wallet")}
        </h3>
        {wallet.bank && (
          <p className="text-sm text-muted-foreground">{wallet.bank.title}</p>
        )}
      </div>
      {wallet.balances.map((balance) => {
        const amount = (value: string) =>
          formatCurrencyAmount(value, language) + " " + balance.code;
        const params = new URLSearchParams({
          storeId,
          recipientWalletId: wallet.id,
          currencyId: balance.currencyId,
        });
        return (
          <div
            key={balance.currencyId}
            className="flex flex-wrap items-end justify-between gap-4 border-t border-border pt-3"
          >
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">
                {balance.roles.map((role) => roleLabels[role]).join(" · ")}
              </p>
              <p className="text-sm">{ru ? "Доступно" : "Available"}</p>
              <p className="break-all text-2xl font-semibold tabular-nums">
                {amount(balance.available)}
              </p>
              <p className="text-sm text-muted-foreground">
                {ru ? "На счёте" : "Balance"} {amount(balance.total)} ·{" "}
                {ru ? "В резерве" : "Reserved"} {amount(balance.held)}
              </p>
            </div>
            {wallet.bank && balance.acceptsTransfers ? (
              <Link
                href={`/${language}/rbac/subjects/wallets?${params}`}
                className={primaryClass}
              >
                {ru ? "Пополнить в " : "Fund in "}
                {balance.code}
              </Link>
            ) : (
              <p className="text-sm text-muted-foreground">
                {!balance.acceptsTransfers
                  ? ru
                    ? `Кошелёк не принимает переводы в ${balance.code}.`
                    : `This wallet does not accept transfers in ${balance.code}.`
                  : ru
                    ? "Для перевода нужен обслуживающий банк."
                    : "A servicing bank is required for transfers."}
              </p>
            )}
          </div>
        );
      })}
    </li>
  );
});

function StoreWallets({
  subjectId,
  storeId,
  storeSlug,
  language,
  canAssign,
}: {
  subjectId: string;
  storeId: string;
  storeSlug: string;
  language: string;
  canAssign: boolean;
}) {
  const ru = language === "ru";
  const accounts = api.walletRead({
    id: subjectId,
    data: { operation: "storeWallets", storeId },
  });
  if (accounts.isPending)
    return (
      <p role="status">{ru ? "Загружаем кошельки…" : "Loading wallets…"}</p>
    );
  const errorStatus = (accounts.error as { status?: number } | null)?.status;
  const accessDenied = errorStatus === 401 || errorStatus === 403;
  const retry = accounts.isError && (
    <div className="space-y-3">
      <p role="alert">
        {ru
          ? "Не удалось загрузить кошельки магазина."
          : "Could not load the store wallets."}
      </p>
      <button
        type="button"
        className={secondaryClass}
        onClick={() => void accounts.refetch()}
      >
        {ru ? "Повторить" : "Retry"}
      </button>
    </div>
  );
  if (accessDenied || !accounts.data) return retry || null;
  if (!accounts.data.length)
    return (
      <div className="space-y-3">
        {retry}
        <p>
          {ru
            ? "Магазину пока не назначен кошелёк для выручки или выплат исполнителям."
            : "This store has no wallet assigned for revenue or agent payouts yet."}
        </p>
        {canAssign && (
          <Link
            className={secondaryClass}
            href={storeSectionHref(language, storeSlug, "settings")}
          >
            {ru ? "Настроить счета" : "Configure accounts"}
          </Link>
        )}
      </div>
    );
  return (
    <>
      {retry}
      <ul className="grid gap-3">
        {accounts.data.map((wallet) => (
          <StoreWalletRow
            key={wallet.id}
            wallet={wallet}
            storeId={storeId}
            language={language}
          />
        ))}
      </ul>
    </>
  );
}

export function ClientComponent({
  widgetId,
  ecommerceModuleStore,
  language,
}: IStoreSectionContentProps) {
  const ru = language === "ru";
  return (
    <StoreSection
      widgetId={widgetId}
      ecommerceModuleStore={ecommerceModuleStore}
      language={language}
      section="wallets"
    >
      {(session) => (
        <section className={storeList.panel}>
          <h2 className={storeList.title}>
            {ru ? "Кошельки магазина" : "Store wallets"}
          </h2>
          {session.access?.store.canViewStoreWallets ? (
            <StoreWallets
              key={session.access.subjectId + ":" + ecommerceModuleStore.id}
              subjectId={session.access.subjectId}
              storeId={ecommerceModuleStore.id}
              storeSlug={ecommerceModuleStore.slug}
              language={language}
              canAssign={!!session.access.store.canManageProviderSettings}
            />
          ) : (
            <StoreSectionStatus
              language={language}
              session={session}
              deniedMessage={
                ru
                  ? "Доступ к кошелькам есть у владельца магазина и администратора."
                  : "Only the store owner and an administrator can view these wallets."
              }
            />
          )}
        </section>
      )}
    </StoreSection>
  );
}
