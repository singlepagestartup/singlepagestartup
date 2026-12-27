"use client";

import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { Select } from "@sps/ui-adapter";
import { Button } from "@sps/shared-ui-shadcn/button";
import { useCallback, useMemo, useState } from "react";
import { storeList } from "../../../../../subject-me-crm-module-store-workspace/primitives";
import { hasStatus } from "../../../../../subject-me-crm-module-store-workspace/view-model";
import {
  StoreProductsRedirect,
  StoreSection,
  type IStoreSectionContentProps,
} from "../StoreSection";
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
  storeSlug: string;
  language: string;
  canManage: boolean;
}

interface IStoreWalletsScope {
  subjectId: string;
  storeId: string;
  enabled: boolean;
}

function useStoreWallets({ subjectId, storeId, enabled }: IStoreWalletsScope) {
  const accounts = subjectApi.storeWallets({
    id: subjectId,
    data: { storeId },
  });
  const overview = subjectApi.wallets({
    id: subjectId,
    enabled,
  });
  const assignments = subjectApi.storeWalletAssignments({
    id: subjectId,
    enabled,
    data: { storeId },
  });
  return { accounts, overview, assignments };
}

function StoreAccounts({
  subjectId,
  storeId,
  storeSlug,
  language,
  canManage,
}: IStoreAccountsProps) {
  const ru = language === "ru";
  const [commandDenial, setCommandDenial] = useState<401 | 403>();
  const [message, setMessage] = useState("");
  const { accounts, overview, assignments } = useStoreWallets({
    subjectId,
    storeId,
    enabled: canManage && !commandDenial,
  });
  const accessDenied =
    hasStatus(accounts.error, 401, 403) ||
    (canManage &&
      (commandDenial === 401 ||
        hasStatus(overview.error, 401) ||
        hasStatus(assignments.error, 401)));
  const managementDenied =
    Boolean(commandDenial) ||
    hasStatus(overview.error, 403) ||
    hasStatus(assignments.error, 403);
  const managementOverview =
    canManage && !managementDenied ? overview.data : undefined;
  const storeAssignments =
    canManage && !managementDenied ? assignments.data : undefined;
  const canEdit = Boolean(managementOverview && storeAssignments);
  const [selectedSource, setSelectedSource] = useState("");
  const otherStores = (managementOverview?.stores ?? []).filter(
    (store) => store.id !== storeId,
  );
  const sourceStoreId = otherStores.find(
    (store) => store.id === selectedSource,
  )?.id;
  const sourceAccounts = subjectApi.storeWallets({
    id: subjectId,
    data: { storeId: sourceStoreId ?? "" },
    enabled: Boolean(sourceStoreId && canEdit),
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
  const ownedWallets = useMemo(
    () =>
      managementOverview?.wallets.filter((wallet) =>
        wallet.actions.includes("assign:" + storeId),
      ) ?? [],
    [managementOverview, storeId],
  );
  const assignable = sourceStoreId
    ? (sourceAccounts.data?.filter((wallet) =>
        wallet.actions.includes("assign:" + storeId),
      ) ?? [])
    : ownedWallets;
  const items = useMemo(() => {
    const owned = new Map(ownedWallets.map((wallet) => [wallet.id, wallet]));
    const codes = new Map(
      managementOverview?.currencies.map(({ id, code }) => [id, code]),
    );
    const rows = new Map<string, IStoreAccountItem>();
    for (const account of accounts.data ?? []) {
      rows.set(account.id, {
        ...account,
        assignments: [],
        canOpenWallet: true,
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
        canOpenWallet: false,
        actions: ownedWallet?.actions ?? [],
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
  }, [accounts.data, managementOverview, ownedWallets, storeAssignments]);

  const save = useCallback(
    async (persist: () => Promise<{ id: string }>, success: string) => {
      setMessage("");
      try {
        // The SDK refreshes the subject's account, assignment and balance queries.
        await persist();
        setMessage(success);
      } catch (error) {
        if (hasStatus(error, 401)) setCommandDenial(401);
        if (hasStatus(error, 403)) setCommandDenial(403);
        throw error;
      }
    },
    [],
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

  if (accessDenied) {
    return <StoreProductsRedirect language={language} storeSlug={storeSlug} />;
  }

  const currencies =
    managementOverview?.currencies.filter(({ code }) => code !== "TOKEN") ?? [];
  const revenueCurrencies = currencies.filter(
    (currency) =>
      !storeAssignments?.some(
        (assignment) =>
          assignment.role === "revenue" &&
          assignment.currencyId === currency.id,
      ),
  );
  const ownerReadFailed =
    canManage && !managementDenied && (overview.isError || assignments.isError);
  const pending =
    accounts.isPending ||
    (canManage && !managementDenied && !canEdit && !ownerReadFailed);

  function retry() {
    if (accounts.isError) void accounts.refetch();
    if (canManage && !managementDenied) {
      if (overview.isError) void overview.refetch();
      if (assignments.isError) void assignments.refetch();
    }
  }

  return (
    <section className={storeList.panel}>
      <div className={storeList.heading}>
        <h2 className={storeList.title}>
          {ru ? "Счета магазина" : "Store accounts"}
        </h2>
        {canEdit && (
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
      {(accounts.isError || ownerReadFailed) && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-destructive">
            {accounts.isError
              ? ru
                ? "Не удалось загрузить остатки по счетам."
                : "Could not load account balances."
              : ru
                ? "Не удалось загрузить настройки счетов."
                : "Could not load account settings."}
          </p>
          <Button type="button" variant="outline" onClick={retry}>
            {ru ? "Повторить" : "Retry"}
          </Button>
        </div>
      )}
      {canManage && managementDenied && (
        <p role="alert" className="text-sm text-destructive">
          {ru
            ? "Управление счетами недоступно."
            : "Account management is unavailable."}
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
      ) : accounts.data && !pending ? (
        <div className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
          {ru
            ? "К магазину пока не подключены счета."
            : "This store has no connected accounts yet."}
        </div>
      ) : null}
      {canEdit && (
        <>
          <p className="text-sm text-muted-foreground">
            {storeAssignments?.some(({ role }) => role === "revenue")
              ? ru
                ? "Оплата с баланса доступна, когда счёт покупателя и счёт магазина обслуживаются одним банком."
                : "Wallet payments require the buyer and store accounts to use the same bank."
              : ru
                ? "Подключите счёт для выручки, чтобы принимать оплату с баланса."
                : "Connect a revenue account to accept wallet payments."}
          </p>
          {sourceSelector}
          {assignable.length > 0 && (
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
      canOpen={(store) => store.canViewStoreWallets === true}
    >
      {({ access }) =>
        access && (
          <StoreAccounts
            key={[
              access.subjectId,
              ecommerceModuleStore.id,
              access.store.canManageProviderSettings,
            ].join(":")}
            subjectId={access.subjectId}
            storeId={ecommerceModuleStore.id}
            storeSlug={ecommerceModuleStore.slug}
            language={language}
            canManage={access.store.canManageProviderSettings === true}
          />
        )
      }
    </StoreSection>
  );
}
