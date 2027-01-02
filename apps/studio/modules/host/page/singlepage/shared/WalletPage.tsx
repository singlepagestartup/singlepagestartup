"use client";
import { useState } from "react";

import { Component as RbacModuleWidget } from "../../../../rbac/widget";
import { WorkspacePage } from "../shared/WorkspacePage";
import { moneyPaths } from "../framework/routes";
import { resolveFrameworkLink } from "../framework/navigation";
import type {
  IComponentProps,
  IAccountView,
} from "../rbac-module-subject-me-money/interface";

function pathForWallet(view: IAccountView, company: boolean) {
  if (!company) return moneyPaths[view === "no-bank" ? "balance" : view];
  const base =
    "/rbac/subjects/ecommerce-module/stores/[ecommerce.stores.id]/billing-module/wallets";
  if (view === "list") return base;
  const account = base + "/[billing.wallets.id]";
  if (view === "balance" || view === "no-bank" || view === "exchange")
    return account;
  return (
    account +
    (view === "transaction"
      ? "/transactions/[billing.transactions.id]"
      : "/" + view)
  );
}

export function WalletPage({
  language = "ru",
  state,
  funded,
  company = false,
  storeId,
  empty,
  walletId,
  transactionId,
  view = walletId ? "balance" : "list",
  longValues,
}: IComponentProps & { company?: boolean; storeId?: string } = {}) {
  const [current, setCurrent] = useState<IAccountView>(view);
  const deposit = resolveFrameworkLink("/ecommerce");
  const href = typeof deposit === "string" ? deposit : deposit.href;
  return (
    <WorkspacePage
      variant={
        company
          ? "rbac-module-subject-me-crm-module-store-workspace"
          : "rbac-module-subject-me-money"
      }
      path={pathForWallet(current, company)}
      title={
        company
          ? language === "ru"
            ? "Счета компании"
            : "Company accounts"
          : language === "ru"
            ? "Деньги"
            : "Money"
      }
      language={language}
      state={state}
      list={current === "list" ? "accounts" : undefined}
    >
      <RbacModuleWidget
        variant="subject-me-wallet-accounts"
        language={language}
        empty={empty}
        longValues={longValues}
        view={view}
        walletId={walletId}
        transactionId={transactionId}
        funded={funded}
        company={company}
        storeId={storeId}
        onNavigate={setCurrent}
        depositHref={language === "ru" ? href + "&args=language:ru" : href}
        linkTarget={typeof deposit === "string" ? "_self" : deposit.target}
      />
    </WorkspacePage>
  );
}
