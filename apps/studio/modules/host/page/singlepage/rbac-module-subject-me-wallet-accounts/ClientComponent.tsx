"use client";
import { useState } from "react";
import type { IAccountView } from "./interface";
import { Component as RbacModuleWidget } from "../../../../rbac/widget";
import { WorkspacePage } from "../shared/WorkspacePage";
import { resolveFrameworkLink } from "../framework/navigation";
import { variant, type IComponentProps } from "./interface";

function pathForWallet(view: IAccountView, company: boolean) {
  const base = company
    ? "/rbac/subjects/ecommerce-module/stores/[ecommerce.stores.id]/billing-module/wallets"
    : "/rbac/subjects/billing-module/wallets";
  if (view === "list") return base;
  const account = base + "/[billing.wallets.id]";
  if (
    view === "balance" ||
    view === "no-bank" ||
    (company && view === "exchange")
  )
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
  role,
  view = "list",
  empty,
  longValues,
}: IComponentProps = {}) {
  const [current, setCurrent] = useState<IAccountView>(view);
  const deposit = resolveFrameworkLink("/ecommerce");
  const href = typeof deposit === "string" ? deposit : deposit.href;
  return (
    <WorkspacePage
      variant={variant}
      path={pathForWallet(current, company)}
      title={
        company
          ? language === "ru"
            ? "Счета компании"
            : "Company accounts"
          : language === "ru"
            ? "Личные счета"
            : "Personal accounts"
      }
      language={language}
      state={state}
    >
      <RbacModuleWidget
        variant="subject-me-wallet-accounts"
        language={language}
        empty={empty}
        longValues={longValues}
        view={view}
        funded={funded}
        company={company}
        storeId={storeId}
        role={role}
        onNavigate={setCurrent}
        depositHref={
          language === "en" ? href.replace(/--default$/, "--english") : href
        }
        linkTarget={typeof deposit === "string" ? "_self" : deposit.target}
      />
    </WorkspacePage>
  );
}
