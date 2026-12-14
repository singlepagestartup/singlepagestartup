"use client";
import { Button } from "@sps/shared-ui-shadcn/button";
import { memo, useCallback, useState } from "react";
import { api } from "@sps/rbac/models/subject/sdk/client";
import type {
  IWalletCommand,
  IWalletCommandResults,
} from "@sps/rbac/models/subject/sdk/model";
import { Select } from "@sps/ui-adapter";
import { BankOfferEditor } from "./BankOfferEditor";

interface IStoreWalletSettingsProps {
  subjectId: string;
  storeId: string;
  language: string;
}

type StoreAssignment = IWalletCommandResults["storeAccounts"][number];
type ManualRole = Exclude<StoreAssignment["role"], "revenue" | "servicing">;
type StoreWalletCommand = Extract<
  IWalletCommand,
  { operation: "createStoreRevenueAccount" | "assign" | "endAssignment" }
>;

interface IStoreWalletAssignmentProps {
  assignment: StoreAssignment;
  label: string;
  disconnectLabel: string;
  sharedRevenueLabel: string;
  onDisconnect: (assignment: StoreAssignment) => void;
}

const StoreWalletAssignment = memo(function StoreWalletAssignment({
  assignment,
  label,
  disconnectLabel,
  sharedRevenueLabel,
  onDisconnect,
}: IStoreWalletAssignmentProps) {
  const disconnect = useCallback(
    () => onDisconnect(assignment),
    [assignment, onDisconnect],
  );
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b py-2 text-sm">
      <div>
        <p>{label}</p>
        {assignment.sharedRevenue && (
          <p className="text-muted-foreground">{sharedRevenueLabel}</p>
        )}
      </div>
      <Button
        variant="ghost"
        type="button"
        className="w-fit rounded-md border px-3 py-2"
        onClick={disconnect}
      >
        {disconnectLabel}
      </Button>
    </div>
  );
});

export function StoreWalletSettings({
  subjectId,
  storeId,
  language,
}: IStoreWalletSettingsProps) {
  const ru = language === "ru",
    overview = api.walletAccounts({ id: subjectId }),
    assigned = api.walletRead({
      id: subjectId,
      data: { operation: "storeAccounts", storeId },
    });
  const [revenueCurrencyId, setRevenueCurrency] = useState(""),
    [walletId, setWallet] = useState(""),
    [currencyId, setCurrency] = useState("");
  const [role, setRole] = useState<ManualRole>("work-funding");
  const [busy, setBusy] = useState(""),
    [message, setMessage] = useState("");
  const roles = {
    revenue: ru ? "Выручка магазина" : "Sales revenue",
    "work-funding": ru ? "Оплата работ" : "Work funding",
    "bank-settlement": ru ? "Расчётный счёт банка" : "Bank settlement",
    exchange: ru ? "Обмен валюты" : "Currency exchange",
    commission: ru ? "Банковская комиссия" : "Bank fees",
    servicing: ru ? "Обслуживание счёта" : "Account servicing",
  };
  const manualRoles: ManualRole[] = [
    "work-funding",
    "bank-settlement",
    "exchange",
    "commission",
  ];
  const currencies =
    overview.data?.currencies.filter((c) => c.code !== "TOKEN") ?? [];
  const revenueCurrencies = currencies.filter(
    (currency) =>
      !assigned.data?.some(
        (a) => a.role === "revenue" && a.currencyId === currency.id,
      ),
  );
  const revenueCurrency = revenueCurrencies.find(
    ({ id }) => id === revenueCurrencyId,
  );
  const code = (id: string) =>
    overview.data?.currencies.find((c) => c.id === id)?.code;
  const wallets =
    overview.data?.wallets.filter((w) => w.ownerId === subjectId) ?? [];
  const roleCurrencies = currencies.filter(
    (c) => role !== "work-funding" || c.code === "USD",
  );
  const eligibleWallets = wallets.filter((w) =>
    roleCurrencies.some((c) => w.allowedCurrencyIds?.includes(c.id)),
  );
  const wallet = eligibleWallets.find((w) => w.id === walletId);
  const walletCurrencies = roleCurrencies.filter((c) =>
    wallet?.allowedCurrencyIds?.includes(c.id),
  );
  const currency = walletCurrencies.find((c) => c.id === currencyId);

  const save = useCallback(
    async (command: StoreWalletCommand, key: string) => {
      if (busy) {
        return;
      }
      setBusy(key);
      setMessage("");
      try {
        await api.walletCommand({ id: subjectId, data: command });
        if (command.operation === "createStoreRevenueAccount") {
          setRevenueCurrency("");
          setMessage(
            ru ? "Счёт для выручки подключён." : "Revenue account connected.",
          );
        } else if (command.operation === "endAssignment") {
          setMessage(ru ? "Счёт отключён." : "Account disconnected.");
        } else {
          setMessage(ru ? "Назначение сохранено." : "Assignment saved.");
        }
      } catch (e) {
        setMessage(
          e instanceof Error
            ? e.message
            : ru
              ? "Не удалось изменить расчётные счета."
              : "Could not update settlement accounts.",
        );
      } finally {
        setBusy("");
      }
    },
    [busy, ru, subjectId],
  );

  const disconnect = useCallback(
    (assignment: StoreAssignment) => {
      void save(
        {
          operation: "endAssignment",
          id: assignment.id,
          walletId: assignment.walletId,
          storeId,
        },
        assignment.id,
      );
    },
    [save, storeId],
  );

  // A failed refetch may retain the last successful response after ownership changes.
  if (assigned.isError || overview.isError) {
    return (
      <p role="alert">
        {ru ? "Назначения недоступны." : "Assignments are unavailable."}
      </p>
    );
  }
  if (!assigned.data) {
    return <p role="status">{ru ? "Загружаем счета…" : "Loading accounts…"}</p>;
  }
  return (
    <section className="space-y-4 rounded-xl border bg-card p-5">
      <h2 className="text-xl font-semibold">
        {ru ? "Расчётные счета магазина" : "Store settlement accounts"}
      </h2>
      <p className="text-sm text-muted-foreground">
        {ru
          ? "Для оплаты с баланса кошелёк покупателя и счёт магазина должны обслуживаться в одном банке. Подключить обслуживание можно в разделе кошельков."
          : "Wallet payments require the buyer and store to use the same bank. Set up bank service in your wallet settings."}
      </p>
      {assigned.data.length > 0 && (
        <fieldset disabled={Boolean(busy)}>
          <legend className="text-sm font-semibold">
            {ru ? "Подключённые счета" : "Connected accounts"}
          </legend>
          {assigned.data.map((assignment) => {
            const title = wallets.find(
              (w) => w.id === assignment.walletId,
            )?.title;
            const currency = assignment.currencyId
              ? code(assignment.currencyId)
              : undefined;
            const titleHasCurrency =
              currency &&
              title
                ?.toUpperCase()
                .split(/[^\p{L}\p{N}-]+/u)
                .includes(currency);
            return (
              <StoreWalletAssignment
                key={assignment.id}
                assignment={assignment}
                label={[
                  roles[assignment.role],
                  title,
                  !titleHasCurrency && currency,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                disconnectLabel={ru ? "Отключить" : "Disconnect"}
                sharedRevenueLabel={
                  ru
                    ? "Этот кошелёк также принимает выручку другого магазина."
                    : "This wallet also receives revenue for another store."
                }
                onDisconnect={disconnect}
              />
            );
          })}
        </fieldset>
      )}
      {!assigned.data.some((a) => a.role === "revenue") && (
        <p className="text-sm">
          {ru
            ? "Оплата с кошелька отключена. Для внешнего провайдера расчётный счёт не требуется."
            : "Wallet payments are off. External providers do not require a settlement account."}
        </p>
      )}
      {revenueCurrencies.length > 0 && (
        <form
          className="grid items-end gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (revenueCurrency) {
              void save(
                {
                  operation: "createStoreRevenueAccount",
                  storeId,
                  currencyId: revenueCurrency.id,
                },
                "new-revenue",
              );
            }
          }}
        >
          <p className="text-sm text-muted-foreground sm:col-span-2">
            {ru
              ? "Новый счёт появится в ваших кошельках и будет привязан к этому магазину."
              : "The new account will appear in your wallets and be linked to this store."}
          </p>
          <label className="grid gap-1 text-sm">
            {ru ? "Валюта выручки" : "Revenue currency"}
            <Select
              ui="shadcn"
              aria-label={ru ? "Валюта выручки" : "Revenue currency"}
              placeholder={ru ? "Выберите валюту" : "Select a currency"}
              value={revenueCurrency?.id ?? ""}
              onValueChange={setRevenueCurrency}
              disabled={Boolean(busy)}
              options={revenueCurrencies.map(({ id, code }) => ({
                label: code,
                value: id,
              }))}
            />
          </label>
          <Button
            type="submit"
            className="min-h-11 w-fit"
            disabled={Boolean(busy) || !revenueCurrency}
          >
            {ru ? "Открыть счёт для выручки" : "Open revenue account"}
          </Button>
        </form>
      )}
      {wallets.length > 0 && (
        <details className="rounded-md border p-4">
          <summary className="cursor-pointer font-semibold">
            {ru
              ? "Счета для работы и банковских услуг"
              : "Work and bank accounts"}
          </summary>
          <form
            className="mt-4 grid gap-3 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (wallet && currency) {
                void save(
                  {
                    operation: "assign",
                    storeId,
                    walletId: wallet.id,
                    currencyId: currency.id,
                    role,
                  },
                  "new-assignment",
                );
              }
            }}
          >
            <label className="grid gap-1 text-sm">
              {ru ? "Назначение" : "Purpose"}
              <Select
                ui="shadcn"
                aria-label={ru ? "Назначение" : "Purpose"}
                value={role}
                onValueChange={(value) => {
                  setRole(value as ManualRole);
                  setWallet("");
                  setCurrency("");
                }}
                options={manualRoles.map((value) => ({
                  value,
                  label: roles[value],
                }))}
              />
            </label>
            <label className="grid gap-1 text-sm">
              {ru ? "Кошелёк" : "Wallet"}
              <Select
                ui="shadcn"
                aria-label={ru ? "Кошелёк" : "Wallet"}
                placeholder={ru ? "Выберите кошелёк" : "Select a wallet"}
                value={wallet?.id ?? ""}
                onValueChange={(value) => {
                  setWallet(value);
                  setCurrency("");
                }}
                options={eligibleWallets.map((w) => ({
                  label: w.title,
                  value: w.id,
                }))}
              />
            </label>
            <label className="grid gap-1 text-sm">
              {ru ? "Валюта" : "Currency"}
              <Select
                ui="shadcn"
                aria-label={ru ? "Валюта" : "Currency"}
                placeholder={ru ? "Выберите валюту" : "Select a currency"}
                value={currency?.id ?? ""}
                onValueChange={setCurrency}
                disabled={!wallet}
                options={walletCurrencies.map(({ id, code }) => ({
                  label: code,
                  value: id,
                }))}
              />
            </label>
            {role === "work-funding" && (
              <p className="text-sm text-muted-foreground sm:col-span-2">
                {ru
                  ? "С этого счёта магазин оплачивает работу назначенного агента. Средства поступят на личный USD-счёт агента."
                  : "The store pays the assigned agent from this account. The agent receives the payment in their own USD account."}
              </p>
            )}
            <Button
              variant="outline"
              type="submit"
              className="min-h-11 w-fit"
              disabled={Boolean(busy) || !currency}
            >
              {ru ? "Назначить счёт" : "Assign account"}
            </Button>
          </form>
        </details>
      )}
      {message && (
        <p role="status" className="break-all text-sm">
          {message}
        </p>
      )}
      {overview.data && (
        <BankOfferEditor
          subjectId={subjectId}
          storeId={storeId}
          language={language}
          currencies={currencies}
        />
      )}
    </section>
  );
}
