"use client";

import { variant as widgetVariant, storeAccountRoleLabels } from "./interface";
import {
  walletHref,
  type IStoreSettlementWallet,
  type IWalletResults,
} from "@sps/rbac/models/subject/sdk/model";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import { CompanyWalletTitle } from "./CompanyWalletTitle";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { memo, useId } from "react";
import { storeList } from "../../../../../subject-me-crm-module-store-workspace/primitives";

interface IStoreAccountRowProps {
  wallet: IStoreSettlementWallet;
  language: string;
  assignments?: IWalletResults["storeAccounts"];
}

export const StoreAccountRow = memo(function StoreAccountRow({
  wallet,
  language,
  assignments,
}: IStoreAccountRowProps) {
  const ru = language === "ru";
  const labels = storeAccountRoleLabels[ru ? "ru" : "en"];
  const titleId = useId();
  const summaryId = useId();
  return (
    <li
      data-module="billing"
      data-model="wallet"
      data-id={wallet.id}
      data-variant={widgetVariant}
      className="min-w-0"
    >
      <Link
        href={walletHref({
          language,
          storeId: wallet.storeId,
          walletId: wallet.id,
        })}
        aria-labelledby={titleId}
        aria-describedby={summaryId}
        className={`${storeList.row} grid grid-cols-[minmax(0,1fr)_1rem] items-center gap-x-3 gap-y-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_1rem]`}
      >
        <span className="grid min-w-0 gap-1">
          <span id={titleId} className="break-words text-sm font-semibold">
            <CompanyWalletTitle wallet={wallet} language={language} />
          </span>
          <span className="break-all font-mono text-xs tracking-tight text-muted-foreground">
            {wallet.id}
          </span>
        </span>
        <span className="grid min-w-0 gap-2 sm:text-right" id={summaryId}>
          {wallet.balances.map((balance) => (
            <span
              key={balance.currencyId}
              data-module="billing"
              data-model="currency"
              data-id={balance.currencyId}
              data-variant={widgetVariant}
              className="grid min-w-0 gap-1 text-sm"
            >
              <span className="break-words font-semibold tabular-nums">
                <span className="sr-only">
                  {ru ? "Доступно" : "Available"}{" "}
                </span>
                {formatCurrencyAmount(balance.available, language)}{" "}
                {balance.code}
              </span>
              <span className="break-words text-muted-foreground">
                {balance.roles.map((role, index) => {
                  const link = assignments?.find(
                    (row) =>
                      row.walletId === wallet.id &&
                      row.currencyId === balance.currencyId &&
                      row.role === role,
                  );
                  return (
                    <span
                      key={role}
                      data-module={link && "ecommerce"}
                      data-relation={link && "stores-to-billing-module-wallets"}
                      data-id={link?.id}
                      data-variant={link && widgetVariant}
                    >
                      {index > 0 && " · "}
                      {labels[role]}
                    </span>
                  );
                })}
              </span>
            </span>
          ))}
        </span>
        <ChevronRight
          aria-hidden="true"
          className={`${storeList.arrow} col-start-2 row-start-1 row-span-2 sm:col-start-3 sm:row-span-1`}
        />
      </Link>
    </li>
  );
});
