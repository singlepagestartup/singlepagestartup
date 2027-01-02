"use client";

import { StoreRowsSkeleton } from "@sps/shared-frontend-components/singlepage/store-management-table/Skeleton";
import { variant as widgetVariant, storeAccountRoleLabels } from "./interface";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import type {
  IStoreSettlementWallet,
  IWalletResults,
} from "@sps/rbac/models/subject/sdk/model";
import { Button } from "@sps/shared-ui-shadcn/button";
import { memo, useCallback, useState } from "react";
import { hasStatus } from "../../../../../subject-me-crm-module-store-workspace/view-model";

export type TStoreAssignment = IWalletResults["storeAccounts"][number];

interface IAssignmentProps {
  assignment: TStoreAssignment;
  code?: string;
  ending: boolean;
  language: string;
  disabled?: boolean;
  onDisconnect: (assignment: TStoreAssignment) => Promise<void>;
}

const AccountAssignment = memo(function AccountAssignment({
  assignment,
  code,
  language,
  onDisconnect,
  disabled,
  ending,
}: IAssignmentProps) {
  const ru = language === "ru";
  const label = storeAccountRoleLabels[ru ? "ru" : "en"][assignment.role];
  const disconnectLabel = ru ? "Отключить" : "Disconnect";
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
      </div>
      <Button
        type="button"
        variant="outline"
        aria-label={[disconnectLabel, label, code].filter(Boolean).join(" · ")}
        disabled={disabled}
        onClick={() => void onDisconnect(assignment)}
      >
        {ending ? (ru ? "Отключаем…" : "Disconnecting…") : disconnectLabel}
      </Button>
    </li>
  );
});

interface IAssignmentListProps {
  language: string;
  subjectId: string;
  storeId: string;
  assignments: IWalletResults["storeAccounts"];
  currencies: { id: string; code: string }[];
  pending?: boolean;
  onDisconnectPendingChange?: (pending: boolean) => void;
}

export function AssignmentList({
  language,
  subjectId,
  storeId,
  assignments,
  currencies,
  pending,
  onDisconnectPendingChange,
}: IAssignmentListProps) {
  const ru = language === "ru";
  const [message, setMessage] = useState("");
  const [endingId, setEndingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const disconnect = useCallback(
    async (assignment: TStoreAssignment) => {
      if (endingId || pending) return;
      setMessage("");
      setError("");
      setEndingId(assignment.id);
      onDisconnectPendingChange?.(true);
      try {
        await subjectApi.ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentFindByIdEnd(
          {
            id: subjectId,
            ecommerceModuleStoreId: storeId,
            billingModuleWalletAssignmentId: assignment.id,
            data: { walletId: assignment.walletId },
          },
        );
        setMessage(ru ? "Счёт отключён." : "Account disconnected.");
      } catch (error) {
        setError(
          hasStatus(error, 401, 403)
            ? ru
              ? "Нет доступа к изменению назначений."
              : "Access denied when changing assignments."
            : ru
              ? "Не удалось отключить счёт."
              : "Could not disconnect the account.",
        );
      } finally {
        setEndingId(null);
        onDisconnectPendingChange?.(false);
      }
    },
    [ru, storeId, subjectId, endingId, pending, onDisconnectPendingChange],
  );
  return (
    <>
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <ul className="grid min-w-0 gap-3">
        {assignments.map((assignment) => (
          <AccountAssignment
            key={assignment.id}
            assignment={assignment}
            code={
              currencies.find(
                (currency) => currency.id === assignment.currencyId,
              )?.code
            }
            language={language}
            ending={assignment.id === endingId}
            disabled={pending || Boolean(endingId)}
            onDisconnect={disconnect}
          />
        ))}
      </ul>
    </>
  );
}

interface IWalletAssignmentsProps {
  subjectId: string;
  language: string;
  wallet: IStoreSettlementWallet;
}

export function WalletAssignments({
  subjectId,
  language,
  wallet,
}: IWalletAssignmentsProps) {
  const ru = language === "ru";
  const storeId = wallet.storeId;
  const assignments =
    subjectApi.ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentFind({
      id: subjectId,
      ecommerceModuleStoreId: storeId,
    });
  const [pending, setPending] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const usd = wallet.balances.find(({ code }) => code === "USD");
  const rows = assignments.data?.filter((item) => item.walletId === wallet.id);
  async function fundWork() {
    if (!usd || pending || disconnecting) return;
    setError("");
    setMessage("");
    setPending(true);
    try {
      await subjectApi.ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentCreate(
        {
          id: subjectId,
          ecommerceModuleStoreId: storeId,
          data: {
            sourceStoreId: storeId,
            walletId: wallet.id,
            currencyId: usd.currencyId,
            role: "work-funding",
          },
        },
      );
      setMessage(ru ? "Назначение сохранено." : "Assignment saved.");
    } catch (error) {
      setError(
        hasStatus(error, 401, 403)
          ? ru
            ? "Нет доступа к изменению назначений."
            : "Access denied when changing assignments."
          : ru
            ? "Не удалось назначить счёт."
            : "Could not assign the account.",
      );
    } finally {
      setPending(false);
    }
  }
  if (assignments.isError)
    return (
      <div className="flex flex-wrap items-center gap-2">
        <p role="alert">
          {hasStatus(assignments.error, 401, 403)
            ? ru
              ? "Управление счетами недоступно."
              : "Account management is unavailable."
            : ru
              ? "Не удалось загрузить назначения."
              : "Could not load assignments."}
        </p>
        <Button
          type="button"
          variant="outline"
          onClick={() => void assignments.refetch()}
        >
          {ru ? "Повторить" : "Retry"}
        </Button>
      </div>
    );
  if (!rows) return <StoreRowsSkeleton language={language} />;
  return (
    <section className="grid min-w-0 gap-3">
      <h3 className="text-base font-semibold">
        {ru ? "Назначения счёта" : "Account assignments"}
      </h3>
      <AssignmentList
        language={language}
        subjectId={subjectId}
        storeId={storeId}
        pending={pending || assignments.isFetching}
        onDisconnectPendingChange={setDisconnecting}
        assignments={rows}
        currencies={wallet.balances.map(({ currencyId, code }) => ({
          id: currencyId,
          code,
        }))}
      />
      {usd?.acceptsTransfers &&
        !usd.roles.includes("work-funding") &&
        !rows.some(
          (item) =>
            item.role === "work-funding" && item.currencyId === usd.currencyId,
        ) && (
          <Button
            type="button"
            variant="outline"
            className="w-fit"
            onClick={fundWork}
            disabled={pending || disconnecting || assignments.isFetching}
          >
            {pending
              ? ru
                ? "Сохраняем…"
                : "Saving…"
              : ru
                ? "Назначить для оплаты работ"
                : "Use for work payments"}
          </Button>
        )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
    </section>
  );
}
