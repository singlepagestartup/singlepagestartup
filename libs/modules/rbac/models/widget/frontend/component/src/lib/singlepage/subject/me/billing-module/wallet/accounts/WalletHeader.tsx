"use client";
import { CopyIdentifier } from "./CopyIdentifier";
import Link from "next/link";
import {
  walletHref,
  type IAccountWallet,
  type IStoreSettlementWallet,
  type IWalletLocation,
} from "@sps/rbac/models/subject/sdk/model";
import { CompanyWalletTitle } from "../../../ecommerce-module/store/wallets/CompanyWalletTitle";

interface IHeadingProps {
  language: string;
  wallet?: IAccountWallet;
  settlement?: IStoreSettlementWallet;
}

export function WalletHeading({ language, wallet, settlement }: IHeadingProps) {
  const personal = language === "ru" ? "Личные счета" : "Personal accounts";
  if (!wallet)
    return (
      <h1 className="text-3xl leading-9 font-semibold tracking-tight">
        {personal}
      </h1>
    );
  return (
    <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="grid min-w-0 gap-1">
        {settlement ? (
          <h2 className="break-words text-xl font-semibold tracking-tight">
            <CompanyWalletTitle wallet={settlement} language={language} />
          </h2>
        ) : (
          <>
            <Link
              href={walletHref({ language })}
              className="inline-flex min-h-11 w-fit items-center rounded-xl text-sm text-muted-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              {personal}
            </Link>
            <h1 className="break-words text-3xl leading-9 font-semibold tracking-tight">
              {wallet.title}
            </h1>
          </>
        )}
      </div>
      <CopyIdentifier
        kind="wallet"
        key={wallet.id}
        value={wallet.id}
        language={language}
      />
    </div>
  );
}

export function WalletNavigation({
  language,
  storeId,
  walletId,
  section,
}: IWalletLocation) {
  const ru = language === "ru";
  const tabs = [
    { section: undefined, label: ru ? "Баланс" : "Balance" },
    { section: "transactions", label: ru ? "Транзакции" : "Transactions" },
    { section: "exchange", label: ru ? "Обмен" : "Exchange" },
    { section: "settings", label: ru ? "Настройки счёта" : "Account settings" },
  ] as const;
  return (
    <nav
      aria-label={ru ? "Разделы счёта" : "Account sections"}
      className="flex flex-wrap gap-x-3 sm:gap-x-5"
    >
      {tabs
        .filter((tab) => !storeId || tab.section !== "exchange")
        .map((tab) => (
          <Link
            className="flex min-h-11 items-center border-b-2 border-transparent py-2 text-sm text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:font-medium aria-[current=page]:text-foreground"
            key={tab.section ?? "balance"}
            aria-current={section === tab.section ? "page" : undefined}
            href={walletHref({
              language,
              storeId,
              walletId,
              section: tab.section,
            })}
          >
            {tab.label}
          </Link>
        ))}
    </nav>
  );
}
