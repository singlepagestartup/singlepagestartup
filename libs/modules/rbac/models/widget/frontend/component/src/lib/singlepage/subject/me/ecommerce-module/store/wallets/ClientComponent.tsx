"use client";

import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { Select } from "@sps/ui-adapter";
import { Button } from "@sps/shared-ui-shadcn/button";
import { useCallback, useMemo, useState } from "react";
import { storeList } from "../../../../../subject-me-crm-module-store-workspace/primitives";
import { hasStatus } from "../../../../../subject-me-crm-module-store-workspace/view-model";
import { StoreSection, type IStoreSectionContentProps } from "../StoreSection";
import { AssignStoreAccount } from "./AssignStoreAccount";
import { BankOfferEditor } from "./BankOfferEditor";
import { CreateRevenueAccountDialog } from "./CreateRevenueAccountDialog";
import {
  StoreAccountRow,
  storeAccountRoleLabels,
  type IStoreAccountItem,
  type TStoreAssignment,
} from "./StoreAccountRow";

interface IStoreAccountsProps {
  subjectId: string;
  storeId: string;
  language: string;
}

function StoreAccounts({ subjectId, storeId, language }: IStoreAccountsProps) {
  const ru = language === "ru";
  const [message, setMessage] = useState("");
  const [commandError, setCommandError] = useState("");
  const accounts = subjectApi.storeWallets({
    id: subjectId,
    data: { storeId },
  });
  const overview = subjectApi.wallets({ id: subjectId });
  const assignments = subjectApi.storeWalletAssignments({
    id: subjectId,
    data: { storeId },
  });
  const personal = hasStatus(overview.error, 401, 403)
    ? undefined
    : overview.data;
  const storeAssignments = hasStatus(assignments.error, 401, 403)
    ? undefined
    : assignments.data;
  const [selectedSource, setSelectedSource] = useState("");
  const otherStores = (personal?.stores ?? []).filter(
    (store) => store.id !== storeId,
  );
  const sourceStoreId = otherStores.find(
    (store) => store.id === selectedSource,
  )?.id;
  const sourceAccounts = subjectApi.storeWallets({
    id: subjectId,
    data: { storeId: sourceStoreId ?? "" },
    enabled: Boolean(sourceStoreId),
  });
  const sourceSelector = otherStores.length > 0 && (
    <Select
      ui="shadcn"
      aria-label={ru ? "Счета для подключения" : "Accounts to connect"}
      className="w-full rounded-md"
      value={sourceStoreId ?? "personal"}
      onValueChange={(id) => setSelectedSource(id === "personal" ? "" : id)}
      options={[
        { value: "personal", label: ru ? "Личные счета" : "Personal accounts" },
        ...otherStores.map((store) => ({
          value: store.id,
          label: store.title,
        })),
      ]}
    />
  );
  const balances = hasStatus(accounts.error, 401, 403)
    ? undefined
    : accounts.data;
  const ownedWallets = personal?.wallets;
  const assignable = sourceStoreId
    ? hasStatus(sourceAccounts.error, 401, 403)
      ? undefined
      : sourceAccounts.data
    : ownedWallets;
  const items = useMemo(() => {
    const owned = new Map(ownedWallets?.map((wallet) => [wallet.id, wallet]));
    const codes = new Map(
      personal?.currencies.map(({ id, code }) => [id, code]),
    );
    const rows = new Map<string, IStoreAccountItem>();
    for (const account of balances ?? []) {
      rows.set(account.id, {
        ...account,
        assignments: [],
        settlement: true,
      });
    }
    for (const assignment of storeAssignments ?? []) {
      const ownedWallet = owned.get(assignment.walletId);
      const row = rows.get(assignment.walletId) ?? {
        id: assignment.walletId,
        title: ownedWallet?.title,
        bank: ownedWallet?.bank,
        balances: [],
        assignments: [],
        settlement: false,
      };
      row.assignments.push({
        assignment,
        code: assignment.currencyId
          ? codes.get(assignment.currencyId)
          : undefined,
      });
      rows.set(assignment.walletId, row);
    }
    return [...rows.values()];
  }, [balances, personal, ownedWallets, storeAssignments]);

  const save = useCallback(
    async (persist: () => Promise<{ id: string }>, success: string) => {
      setMessage("");
      setCommandError("");
      try {
        await persist();
        setMessage(success);
      } catch (error) {
        if (hasStatus(error, 401, 403))
          setCommandError(
            ru
              ? "Сервер отклонил изменение настроек счёта. Доступ запрещён."
              : "Access denied when changing these account settings.",
          );
        throw error;
      }
    },
    [ru],
  );
  const disconnect = useCallback(
    (assignment: TStoreAssignment) =>
      save(
        () =>
          subjectApi.endStoreWalletAssignment({
            id: subjectId,
            data: {
              assignmentId: assignment.id,
              walletId: assignment.walletId,
              storeId,
            },
          }),
        ru ? "Счёт отключён." : "Account disconnected.",
      ),
    [ru, save, storeId, subjectId],
  );

  const currencies =
    personal?.currencies.filter(({ code }) => code !== "TOKEN") ?? [];
  const revenueCurrencies = currencies.filter(
    (currency) =>
      !storeAssignments?.some(
        (assignment) =>
          assignment.role === "revenue" &&
          assignment.currencyId === currency.id,
      ),
  );
  const pending =
    accounts.isPending ||
    overview.isPending ||
    assignments.isPending ||
    Boolean(sourceStoreId && sourceAccounts.isPending);
  const failed = [
    accounts,
    overview,
    assignments,
    ...(sourceStoreId ? [sourceAccounts] : []),
  ].filter((query) => query.isError);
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

  return (
    <section className={storeList.panel}>
      <div className={storeList.heading}>
        <h2 className={storeList.title}>
          {ru ? "Счета магазина" : "Store accounts"}
        </h2>
        {currencies.length > 0 && (
          <CreateRevenueAccountDialog
            language={language}
            currencies={revenueCurrencies}
            onCreate={(currencyId) =>
              save(
                () =>
                  subjectApi.createStoreRevenueAccount({
                    id: subjectId,
                    data: { storeId, currencyId },
                  }),
                ru
                  ? "Счёт для выручки подключён."
                  : "Revenue account connected.",
              )
            }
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
      {commandError && (
        <p role="alert" className="text-sm text-destructive">
          {commandError}
        </p>
      )}
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
      {pending && (
        <p role="status" className="text-sm text-muted-foreground">
          {ru ? "Загружаем счета…" : "Loading accounts…"}
        </p>
      )}
      {items.length > 0 ? (
        <ul className="grid gap-3">
          {items.map((account) => (
            <StoreAccountRow
              key={account.id}
              account={account}
              language={language}
              storeId={storeId}
              onDisconnect={disconnect}
            />
          ))}
        </ul>
      ) : balances && !pending ? (
        <div className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
          {ru
            ? "К магазину пока не подключены счета."
            : "This store has no connected accounts yet."}
        </div>
      ) : null}
      {personal && (
        <>
          {storeAssignments && (
            <p className="text-sm text-muted-foreground">
              {storeAssignments?.some(({ role }) => role === "revenue")
                ? ru
                  ? "Оплата с баланса доступна, когда счёт покупателя и счёт магазина обслуживаются одним банком."
                  : "Wallet payments require the buyer and store accounts to use the same bank."
                : ru
                  ? "Подключите счёт для выручки, чтобы принимать оплату с баланса."
                  : "Connect a revenue account to accept wallet payments."}
            </p>
          )}
          {sourceSelector}
          {assignable && assignable.length > 0 && (
            <AssignStoreAccount
              language={language}
              key={JSON.stringify([
                sourceStoreId,
                assignable.map((wallet) => wallet.id),
              ])}
              wallets={assignable}
              currencies={currencies}
              roles={storeAccountRoleLabels[ru ? "ru" : "en"]}
              onAssign={(walletId, currencyId, role) =>
                save(
                  () =>
                    subjectApi.assignStoreWallet({
                      id: subjectId,
                      data: {
                        storeId,
                        sourceStoreId,
                        walletId,
                        currencyId,
                        role,
                      },
                    }),
                  ru ? "Назначение сохранено." : "Assignment saved.",
                )
              }
            />
          )}
          <BankOfferEditor
            onDenied={setCommandError}
            subjectId={subjectId}
            storeId={storeId}
            language={language}
            currencies={currencies}
          />
        </>
      )}
    </section>
  );
}

export function ClientComponent({
  widgetId,
  ecommerceModuleStore,
  language,
}: IStoreSectionContentProps) {
  return (
    <StoreSection
      widgetId={widgetId}
      ecommerceModuleStore={ecommerceModuleStore}
      language={language}
      section="wallets"
    >
      {({ subjectId, pending }) =>
        subjectId ? (
          <StoreAccounts
            key={[subjectId, ecommerceModuleStore.id].join(":")}
            subjectId={subjectId}
            storeId={ecommerceModuleStore.id}
            language={language}
          />
        ) : pending ? (
          <p role="status">
            {language === "ru" ? "Загружаем счета…" : "Loading accounts…"}
          </p>
        ) : (
          <p role="alert">
            {language === "ru"
              ? "Войдите, чтобы открыть счета магазина."
              : "Sign in to open store accounts."}
          </p>
        )
      }
    </StoreSection>
  );
}
