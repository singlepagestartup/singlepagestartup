"use client";

import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { Button, settingsFormStyles } from "@sps/shared-ui-shadcn";
import { Select } from "@sps/ui-adapter";
import { useState } from "react";
import { hasStatus } from "../../../../../subject-me-crm-module-store-workspace/view-model";
import { AssignStoreAccount } from "./AssignStoreAccount";
import { BankOfferEditor } from "./BankOfferEditor";
import { AssignmentList, type TStoreAssignment } from "./WalletAssignments";
import { storeAccountRoleLabels, variant as widgetVariant } from "./interface";

interface IStorePaymentSettingsProps {
  subjectId: string;
  storeId: string;
  language: string;
  banking: boolean;
}

export function StorePaymentSettings({
  subjectId,
  storeId,
  language,
  banking,
}: IStorePaymentSettingsProps) {
  const ru = language === "ru";
  const [selectedSource, setSelectedSource] = useState("");
  const [message, setMessage] = useState("");
  const [commandError, setCommandError] = useState("");
  const scope = { id: subjectId, ecommerceModuleStoreId: storeId };
  const overview = subjectApi.billingModuleWalletFind({ id: subjectId });
  const assignments =
    subjectApi.ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentFind(
      scope,
    );
  const accounts =
    subjectApi.ecommerceModuleStoreFindByIdBillingModuleWalletFind(scope);
  const personal = hasStatus(overview.error, 401, 403)
    ? undefined
    : overview.data;
  const balances = hasStatus(accounts.error, 401, 403)
    ? undefined
    : accounts.data;
  const active = hasStatus(assignments.error, 401, 403)
    ? undefined
    : assignments.data;
  const stores = (personal?.stores ?? []).filter(
    (store) => banking || store.id !== storeId,
  );
  const sourceStoreId = stores.find((store) => store.id === selectedSource)?.id;
  const external = Boolean(sourceStoreId && sourceStoreId !== storeId);
  const sources =
    subjectApi.ecommerceModuleStoreFindByIdBillingModuleWalletFind({
      id: subjectId,
      ecommerceModuleStoreId: sourceStoreId ?? "",
      enabled: external,
    });
  const assignable =
    sourceStoreId === storeId
      ? balances
      : external
        ? hasStatus(sources.error, 401, 403)
          ? undefined
          : sources.data
        : personal?.wallets;
  const currencies =
    personal?.currencies.filter(({ code }) => code !== "TOKEN") ?? [];
  const failed = [
    overview,
    assignments,
    accounts,
    ...(external ? [sources] : []),
  ].filter((query) => query.isError);
  const denied = failed.some((query) => hasStatus(query.error, 401, 403));
  const pending =
    overview.isPending ||
    assignments.isPending ||
    accounts.isPending ||
    (external && sources.isPending);
  const companyWalletIds = new Set(balances?.map((wallet) => wallet.id));
  const groups = new Map<string, TStoreAssignment[]>();
  for (const assignment of active ?? []) {
    const companyUse =
      assignment.role === "work-funding" || assignment.role === "revenue";
    const belongsToTab = banking ? !companyUse : companyUse;
    if (!belongsToTab) continue;
    // Client servicing and accounts outside the current currency policy
    // can still be disconnected without a settlement page.
    if (
      assignment.role !== "servicing" &&
      companyWalletIds.has(assignment.walletId)
    )
      continue;
    const rows = groups.get(assignment.walletId) ?? [];
    rows.push(assignment);
    groups.set(assignment.walletId, rows);
  }

  const availableAccounts = banking
    ? assignable
    : assignable?.filter(
        (wallet) =>
          !active?.some(
            (item) =>
              item.walletId === wallet.id && item.role === "work-funding",
          ),
      );

  async function assign(
    walletId: string,
    currencyId: string,
    role: Exclude<TStoreAssignment["role"], "servicing" | "revenue">,
  ) {
    setMessage("");
    setCommandError("");
    try {
      await subjectApi.ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentCreate(
        {
          ...scope,
          data: { sourceStoreId, walletId, currencyId, role },
        },
      );
      setMessage(ru ? "Назначение сохранено." : "Assignment saved.");
    } catch (error) {
      if (hasStatus(error, 401, 403))
        setCommandError(
          ru
            ? "Нет доступа к изменению назначений."
            : "Access denied when changing assignments.",
        );
      throw error;
    }
  }

  return (
    <section className={settingsFormStyles.panel}>
      <div className="grid min-w-0 gap-5">
        <h2 className={settingsFormStyles.title}>
          {banking
            ? ru
              ? "Назначить банковский счёт"
              : "Assign a bank account"
            : ru
              ? "Подключить существующий счёт"
              : "Connect an existing account"}
        </h2>
        {failed.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <p role="alert" className="text-sm text-destructive">
              {denied
                ? ru
                  ? "Управление счетами недоступно."
                  : "Account management is unavailable."
                : ru
                  ? "Не удалось загрузить настройки счетов."
                  : "Could not load account settings."}
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                for (const query of failed) void query.refetch();
              }}
            >
              {ru ? "Повторить" : "Retry"}
            </Button>
          </div>
        )}
        {pending && (
          <p role="status">
            {ru ? "Загружаем настройки…" : "Loading settings…"}
          </p>
        )}
        {commandError && (
          <p className="text-sm text-destructive" role="alert">
            {commandError}
          </p>
        )}
        {message && (
          <p role="status" className="text-sm">
            {message}
          </p>
        )}
        {stores.length > 0 && (
          <label className={settingsFormStyles.label}>
            {ru ? "Счета для подключения" : "Accounts to connect"}
            <Select
              ui="shadcn"
              aria-label={ru ? "Счета для подключения" : "Accounts to connect"}
              value={sourceStoreId ?? "personal"}
              onValueChange={(id) =>
                setSelectedSource(id === "personal" ? "" : id)
              }
              options={[
                {
                  value: "personal",
                  label: ru ? "Личные счета" : "Personal accounts",
                },
                ...stores.map((store) => ({
                  value: store.id,
                  label: store.title,
                })),
              ]}
            />
          </label>
        )}
        {personal && availableAccounts && (
          <AssignStoreAccount
            key={sourceStoreId ?? "personal"}
            banking={banking}
            language={language}
            wallets={availableAccounts}
            currencies={currencies}
            roles={storeAccountRoleLabels[ru ? "ru" : "en"]}
            onAssign={assign}
          />
        )}
        {balances && groups.size > 0 && (
          <section className="grid min-w-0 gap-3 border-t border-border pt-5">
            <h3 className="text-base font-semibold">
              {banking
                ? ru
                  ? "Клиентские и подключённые счета"
                  : "Client and linked accounts"
                : ru
                  ? "Подключённые счета"
                  : "Linked accounts"}
            </h3>
            <ul className="grid min-w-0 gap-3">
              {[...groups].map(([walletId, rows]) => {
                const owned = personal?.wallets.find(
                  (item) => item.id === walletId,
                );
                const client = rows.some((item) => item.role === "servicing");
                return (
                  <li
                    key={walletId}
                    data-module="billing"
                    data-model="wallet"
                    data-id={walletId}
                    data-variant={widgetVariant}
                    className="grid min-w-0 gap-3 rounded-xl border border-border p-4"
                  >
                    <h4 className="break-words font-semibold">
                      {owned?.title ||
                        (client
                          ? ru
                            ? "Счёт клиента"
                            : "Client account"
                          : ru
                            ? "Счёт компании"
                            : "Company account")}
                    </h4>
                    <AssignmentList
                      language={language}
                      subjectId={subjectId}
                      storeId={storeId}
                      pending={assignments.isFetching}
                      assignments={rows}
                      currencies={currencies}
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {banking && personal && (
          <BankOfferEditor
            language={language}
            subjectId={subjectId}
            storeId={storeId}
            currencies={currencies}
            onDenied={setCommandError}
          />
        )}
      </div>
    </section>
  );
}
