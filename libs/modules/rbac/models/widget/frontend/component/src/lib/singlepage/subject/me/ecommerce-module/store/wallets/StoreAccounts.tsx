"use client";

import { StoreRowsSkeleton } from "@sps/shared-frontend-components/singlepage/store-management-table/Skeleton";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { Button } from "@sps/shared-ui-shadcn/button";
import { useState } from "react";
import { storeList } from "../../../../../subject-me-crm-module-store-workspace/primitives";
import { hasStatus } from "../../../../../subject-me-crm-module-store-workspace/view-model";
import { CreateRevenueAccountDialog } from "./CreateRevenueAccountDialog";
import { StoreAccountRow } from "./StoreAccountRow";

interface IStoreAccountsProps {
  subjectId: string;
  storeId: string;
  language: string;
}

export function StoreAccounts({
  subjectId,
  storeId,
  language,
}: IStoreAccountsProps) {
  const ru = language === "ru";
  const [message, setMessage] = useState("");
  const accounts =
    subjectApi.ecommerceModuleStoreFindByIdBillingModuleWalletFind({
      id: subjectId,
      ecommerceModuleStoreId: storeId,
    });
  const options =
    subjectApi.ecommerceModuleStoreFindByIdBillingModuleWalletOptions({
      id: subjectId,
      ecommerceModuleStoreId: storeId,
    });
  const assignments =
    subjectApi.ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentFind({
      id: subjectId,
      ecommerceModuleStoreId: storeId,
    });
  const available = hasStatus(options.error, 401, 403)
    ? undefined
    : options.data;
  const storeAssignments = hasStatus(assignments.error, 401, 403)
    ? undefined
    : assignments.data;
  const balances = hasStatus(accounts.error, 401, 403)
    ? undefined
    : accounts.data;
  const items = [
    ...new Map(balances?.map((wallet) => [wallet.id, wallet])).values(),
  ];
  const currencies =
    available?.currencies.filter(({ code }) => code !== "TOKEN") ?? [];
  const revenueCurrencies = currencies.filter(
    (currency) =>
      !storeAssignments?.some(
        (assignment) =>
          assignment.role === "revenue" &&
          assignment.currencyId === currency.id,
      ),
  );
  const pending =
    accounts.isPending || options.isPending || assignments.isPending;
  const failed = [accounts, options, assignments].filter(
    (query) => query.isError,
  );
  const retry = () => {
    for (const query of failed) void query.refetch();
  };
  const denied = failed.some((query) => hasStatus(query.error, 401, 403));
  const readError = () => {
    if (hasStatus(assignments.error, 401, 403))
      return ru
        ? "Управление счетами недоступно."
        : "Account management is unavailable.";
    if (denied)
      return ru
        ? "Доступ к данным счёта запрещён."
        : "Access denied to account data.";
    if (accounts.isError)
      return ru
        ? "Не удалось загрузить остатки по счетам."
        : "Could not load account balances.";
    return ru
      ? "Не удалось загрузить настройки счетов."
      : "Could not load account settings.";
  };

  async function create(currencyId: string) {
    setMessage("");
    try {
      await subjectApi.ecommerceModuleStoreFindByIdBillingModuleRevenueAccountCreate(
        {
          id: subjectId,
          ecommerceModuleStoreId: storeId,
          data: { currencyId },
        },
      );
      setMessage(ru ? "Счёт создан." : "Account created.");
    } catch (error) {
      if (hasStatus(error, 401, 403))
        setMessage(
          ru
            ? "Нет доступа к созданию счёта."
            : "Access denied when creating an account.",
        );
      throw error;
    }
  }

  return (
    <section
      className={storeList.panel}
      aria-labelledby="store-accounts-heading"
    >
      <div className={storeList.heading}>
        <h2 className={storeList.title} id="store-accounts-heading">
          {ru ? "Счета" : "Accounts"}
        </h2>
        {currencies.length > 0 && (
          <CreateRevenueAccountDialog
            language={language}
            currencies={revenueCurrencies}
            onCreate={create}
          />
        )}
      </div>
      {failed.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-destructive">
            {readError()}
          </p>
          <Button type="button" variant="outline" onClick={retry}>
            {ru ? "Повторить" : "Retry"}
          </Button>
        </div>
      )}
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
      {pending && !items.length && !failed.length && (
        <StoreRowsSkeleton language={language} />
      )}
      {items.length > 0 ? (
        <ul className="grid min-w-0 gap-2">
          {items.map((wallet) => (
            <StoreAccountRow
              key={wallet.id}
              wallet={wallet}
              language={language}
              assignments={storeAssignments}
            />
          ))}
        </ul>
      ) : balances && !pending ? (
        <p className="text-sm text-muted-foreground">
          {ru
            ? "У компании пока нет счетов."
            : "This company has no accounts yet."}
        </p>
      ) : null}
    </section>
  );
}
