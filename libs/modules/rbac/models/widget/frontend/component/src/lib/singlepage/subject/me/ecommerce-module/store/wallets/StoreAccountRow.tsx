"use client";

import { variant as widgetVariant } from "./interface";
import type {
  IStoreSettlementWallet,
  IWalletResults,
} from "@sps/rbac/models/subject/sdk/model";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import { Button } from "@sps/shared-ui-shadcn/button";
import Link from "next/link";
import { memo, useCallback, useState } from "react";
import {
  primaryClass,
  secondaryClass,
} from "../../../../../subject-me-crm-module-store-workspace/primitives";

export type TStoreAssignment = IWalletResults["storeAccounts"][number];

export const storeAccountRoleLabels: Record<
  "ru" | "en",
  Record<TStoreAssignment["role"], string>
> = {
  ru: {
    revenue: "Выручка магазина",
    "work-funding": "Оплата работ",
    "bank-settlement": "Расчётный счёт банка",
    exchange: "Обмен валюты",
    commission: "Банковская комиссия",
    servicing: "Обслуживание счёта",
  },
  en: {
    revenue: "Sales revenue",
    "work-funding": "Work funding",
    "bank-settlement": "Bank settlement",
    exchange: "Currency exchange",
    commission: "Bank fees",
    servicing: "Account servicing",
  },
};

interface IAccountAssignment {
  assignment: TStoreAssignment;
  code?: string;
}

export interface IStoreAccountItem {
  id: string;
  title?: string;
  bank?: IStoreSettlementWallet["bank"];
  balances: IStoreSettlementWallet["balances"];
  assignments: IAccountAssignment[];
  canOpenWallet?: boolean;
  actions: string[];
}

interface IStoreAccountRowProps {
  account: IStoreAccountItem;
  storeId: string;
  language: string;
  onDisconnect: (assignment: TStoreAssignment) => Promise<void>;
}

interface IAssignmentProps extends IAccountAssignment {
  canDisconnect: boolean;
  language: string;
  onDisconnect: IStoreAccountRowProps["onDisconnect"];
}

const AccountAssignment = memo(function AccountAssignment({
  assignment,
  canDisconnect,
  code,
  language,
  onDisconnect,
}: IAssignmentProps) {
  const ru = language === "ru";
  const label = storeAccountRoleLabels[ru ? "ru" : "en"][assignment.role];
  const disconnectLabel = ru ? "Отключить" : "Disconnect";
  const [disconnecting, setDisconnecting] = useState(false);
  const [error, setError] = useState(false);
  const disconnect = useCallback(async () => {
    if (disconnecting) return;
    setDisconnecting(true);
    setError(false);
    try {
      await onDisconnect(assignment);
    } catch {
      setError(true);
    } finally {
      setDisconnecting(false);
    }
  }, [assignment, disconnecting, onDisconnect]);

  return (
    <li
      data-module="ecommerce"
      data-relation="stores-to-billing-module-wallets"
      data-id={assignment.id}
      data-variant={widgetVariant}
      className="flex flex-wrap items-center justify-between gap-2 text-sm"
    >
      <div className="space-y-1">
        <p>{[label, code].filter(Boolean).join(" · ")}</p>
        {assignment.sharedRevenue && (
          <p className="text-muted-foreground">
            {ru
              ? "Этот счёт также принимает выручку другого магазина."
              : "This account also receives revenue for another store."}
          </p>
        )}
        {error && (
          <p role="alert" className="text-destructive">
            {ru
              ? "Не удалось отключить счёт."
              : "Could not disconnect the account."}
          </p>
        )}
      </div>
      <Button
        type="button"
        variant="outline"
        className={secondaryClass}
        aria-label={[disconnectLabel, label, code].filter(Boolean).join(" · ")}
        disabled={disconnecting || !canDisconnect}
        onClick={disconnect}
      >
        {disconnecting
          ? ru
            ? "Отключаем…"
            : "Disconnecting…"
          : disconnectLabel}
      </Button>
    </li>
  );
});

export const StoreAccountRow = memo(function StoreAccountRow({
  account,
  storeId,
  language,
  onDisconnect,
}: IStoreAccountRowProps) {
  const ru = language === "ru";
  const roles = storeAccountRoleLabels[ru ? "ru" : "en"];
  const otherAssignments = account.assignments.filter(
    ({ assignment }) =>
      !account.balances.some(
        ({ currencyId }) => currencyId === assignment.currencyId,
      ),
  );

  return (
    <li
      data-module="billing"
      data-model="wallet"
      data-id={account.id}
      data-variant={widgetVariant}
      className="grid min-w-0 gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="break-words text-lg font-semibold">
            {account.title || (ru ? "Счёт магазина" : "Store account")}
          </h3>
          {account.bank && (
            <p className="text-sm text-muted-foreground">
              {account.bank.title}
            </p>
          )}
        </div>
        {account.canOpenWallet && (
          <Link
            className={secondaryClass}
            href={
              "/" +
              language +
              "/rbac/subjects/wallets?" +
              new URLSearchParams({ walletId: account.id, storeId })
            }
          >
            {ru ? "Открыть счёт" : "Open account"}
          </Link>
        )}
      </div>
      {account.balances.map((balance) => {
        const amount = (value: string) =>
          formatCurrencyAmount(value, language) + " " + balance.code;
        const params = new URLSearchParams({
          storeId,
          recipientWalletId: account.id,
          currencyId: balance.currencyId,
        });
        const assignments = account.assignments.filter(
          ({ assignment }) => assignment.currencyId === balance.currencyId,
        );
        const otherRoles = balance.roles.filter(
          (role) =>
            !assignments.some(({ assignment }) => assignment.role === role),
        );
        return (
          <div
            key={balance.currencyId}
            className="grid gap-3 border-t border-border pt-3"
          >
            {assignments.length > 0 && (
              <ul className="grid gap-2">
                {assignments.map(({ assignment }) => (
                  <AccountAssignment
                    key={assignment.id}
                    assignment={assignment}
                    canDisconnect={account.actions.includes(
                      "end-assignment:" + assignment.id,
                    )}
                    code={balance.code}
                    language={language}
                    onDisconnect={onDisconnect}
                  />
                ))}
              </ul>
            )}
            {otherRoles.length > 0 && (
              <p className="text-sm text-muted-foreground">
                {otherRoles.map((role) => roles[role]).join(" · ")}
              </p>
            )}
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <p className="text-sm">{ru ? "Доступно" : "Available"}</p>
                <p className="break-words text-2xl font-semibold tabular-nums">
                  {amount(balance.available)}
                </p>
                <p className="text-sm text-muted-foreground">
                  {ru ? "На счёте" : "Balance"} {amount(balance.total)} ·{" "}
                  {ru ? "В резерве" : "Reserved"} {amount(balance.held)}
                </p>
              </div>
              {account.bank && balance.acceptsTransfers ? (
                <Link
                  href={"/" + language + "/rbac/subjects/wallets?" + params}
                  className={primaryClass}
                >
                  {ru ? "Пополнить в " : "Fund in "}
                  {balance.code}
                </Link>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {!balance.acceptsTransfers
                    ? ru
                      ? "Счёт не принимает переводы в " + balance.code + "."
                      : "This account does not accept transfers in " +
                        balance.code +
                        "."
                    : ru
                      ? "Для перевода нужен обслуживающий банк."
                      : "A servicing bank is required for transfers."}
                </p>
              )}
            </div>
          </div>
        );
      })}
      {otherAssignments.length > 0 && (
        <ul className="grid gap-2 border-t border-border pt-3">
          {otherAssignments.map(({ assignment, code }) => (
            <AccountAssignment
              key={assignment.id}
              assignment={assignment}
              canDisconnect={account.actions.includes(
                "end-assignment:" + assignment.id,
              )}
              code={code}
              language={language}
              onDisconnect={onDisconnect}
            />
          ))}
        </ul>
      )}
    </li>
  );
});
