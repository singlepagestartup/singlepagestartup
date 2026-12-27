"use client";

import type { IWalletOverview } from "@sps/rbac/models/subject/sdk/model";
import { Button } from "@sps/shared-ui-shadcn/button";
import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import { Select } from "@sps/ui-adapter";
import { useState, type FormEvent } from "react";
import type { TStoreAssignment } from "./StoreAccountRow";

type TManualRole = Exclude<TStoreAssignment["role"], "revenue" | "servicing">;

interface IAssignStoreAccountProps {
  language: string;
  wallets: IWalletOverview["wallets"];
  currencies: IWalletOverview["currencies"];
  roles: Record<TStoreAssignment["role"], string>;
  onAssign: (
    walletId: string,
    currencyId: string,
    role: TManualRole,
  ) => Promise<void>;
}

const manualRoles: TManualRole[] = [
  "work-funding",
  "bank-settlement",
  "exchange",
  "commission",
];

export function AssignStoreAccount({
  language,
  wallets,
  currencies,
  roles,
  onAssign,
}: IAssignStoreAccountProps) {
  const ru = language === "ru";
  const [role, setRole] = useState<TManualRole | "">("");
  const [walletId, setWalletId] = useState("");
  const [currencyId, setCurrencyId] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const roleCurrencies = currencies.filter(
    ({ code }) => role !== "work-funding" || code === "USD",
  );
  const eligibleWallets = wallets.filter(
    (wallet) =>
      wallet.actions.includes("assign") &&
      roleCurrencies.some((currency) =>
        wallet.allowedCurrencyIds?.includes(currency.id),
      ),
  );
  const wallet = eligibleWallets.find(({ id }) => id === walletId);
  const walletCurrencies = roleCurrencies.filter(({ id }) =>
    wallet?.allowedCurrencyIds?.includes(id),
  );
  const currency = walletCurrencies.find(({ id }) => id === currencyId);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!role || !wallet || !currency || pending) return;
    setPending(true);
    setError(false);
    try {
      await onAssign(wallet.id, currency.id, role);
      setWalletId("");
      setCurrencyId("");
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <details className="rounded-xl border border-border p-4">
      <summary className="cursor-pointer font-semibold">
        {ru ? "Счета для работы и банковских услуг" : "Work and bank accounts"}
      </summary>
      <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={submit}>
        <label className={settingsFormStyles.label}>
          {ru ? "Назначение" : "Purpose"}
          <Select
            ui="shadcn"
            aria-label={ru ? "Назначение" : "Purpose"}
            placeholder={ru ? "Выберите назначение" : "Select a purpose"}
            value={role}
            disabled={pending}
            onValueChange={(value) => {
              setRole(manualRoles.find((item) => item === value) ?? "");
              setWalletId("");
              setCurrencyId("");
            }}
            options={manualRoles.map((value) => ({
              value,
              label: roles[value],
            }))}
          />
        </label>
        <label className={settingsFormStyles.label}>
          {ru ? "Счёт" : "Account"}
          <Select
            ui="shadcn"
            aria-label={ru ? "Счёт" : "Account"}
            placeholder={ru ? "Выберите счёт" : "Select an account"}
            value={wallet?.id ?? ""}
            disabled={pending || !role}
            onValueChange={(value) => {
              setWalletId(value);
              setCurrencyId("");
            }}
            options={eligibleWallets.map(({ id, title }) => ({
              value: id,
              label: title,
            }))}
          />
        </label>
        <label className={settingsFormStyles.label}>
          {ru ? "Валюта" : "Currency"}
          <Select
            ui="shadcn"
            aria-label={ru ? "Валюта" : "Currency"}
            placeholder={ru ? "Выберите валюту" : "Select a currency"}
            value={currency?.id ?? ""}
            onValueChange={setCurrencyId}
            disabled={pending || !wallet}
            options={walletCurrencies.map(({ id, code }) => ({
              value: id,
              label: code,
            }))}
          />
        </label>
        {role === "work-funding" && (
          <p className="text-sm text-muted-foreground sm:col-span-2">
            {ru
              ? "С этого счёта магазин оплачивает работу назначенного исполнителя. Выплата поступает на его личный счёт в USD."
              : "The store pays the assigned agent from this account. The agent receives the payment in their own USD account."}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive sm:col-span-2">
            {ru
              ? "Не удалось назначить счёт."
              : "Could not assign the account."}
          </p>
        )}
        <div className="sm:col-span-2">
          <Button
            variant="outline"
            type="submit"
            className={settingsFormStyles.secondary}
            disabled={pending || !role || !currency}
          >
            {pending
              ? ru
                ? "Сохраняем…"
                : "Saving…"
              : ru
                ? "Назначить счёт"
                : "Assign account"}
          </Button>
        </div>
      </form>
    </details>
  );
}
