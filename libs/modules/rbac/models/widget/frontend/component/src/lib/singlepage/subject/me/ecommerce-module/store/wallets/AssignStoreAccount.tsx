"use client";
import { formatCurrencyLabel } from "@sps/shared-frontend-client-utils";

import type { IWalletOverview } from "@sps/rbac/models/subject/sdk/model";
import { Button } from "@sps/shared-ui-shadcn/button";
import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import { Select } from "@sps/ui-adapter";
import { useState, type FormEvent } from "react";
import type { TStoreAssignment } from "./WalletAssignments";

type TManualRole = Exclude<TStoreAssignment["role"], "revenue" | "servicing">;

interface IAssignStoreAccountProps {
  language: string;
  banking: boolean;
  wallets: IWalletOverview["wallets"];
  currencies: IWalletOverview["currencies"];
  roles: Record<TStoreAssignment["role"], string>;
  onAssign: (
    walletId: string,
    currencyId: string,
    role: TManualRole,
  ) => Promise<void>;
}

const bankRoles: TManualRole[] = ["bank-settlement", "exchange", "commission"];

export function AssignStoreAccount({
  language,
  banking,
  wallets,
  currencies,
  roles,
  onAssign,
}: IAssignStoreAccountProps) {
  const ru = language === "ru";
  const [role, setRole] = useState<TManualRole | "">(
    banking ? "" : "work-funding",
  );
  const [walletId, setWalletId] = useState("");
  const [currencyId, setCurrencyId] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const roleCurrencies = currencies.filter(
    ({ code }) => role !== "work-funding" || code === "USD",
  );
  const eligibleWallets = wallets.filter((wallet) =>
    roleCurrencies.some((currency) => wallet.currencyIds.includes(currency.id)),
  );
  const wallet = eligibleWallets.find(({ id }) => id === walletId);
  const walletCurrencies = roleCurrencies.filter(({ id }) =>
    wallet?.currencyIds.includes(id),
  );
  const currency = banking
    ? walletCurrencies.find(({ id }) => id === currencyId)
    : walletCurrencies[0];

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
    <form className="grid min-w-0 gap-4 sm:grid-cols-2" onSubmit={submit}>
      {banking && (
        <label className={settingsFormStyles.label}>
          {ru ? "Назначение" : "Purpose"}
          <Select
            ui="shadcn"
            aria-label={ru ? "Назначение" : "Purpose"}
            placeholder={ru ? "Выберите назначение" : "Select a purpose"}
            value={role}
            disabled={pending}
            onValueChange={(value) => {
              setRole(bankRoles.find((item) => item === value) ?? "");
              setWalletId("");
              setCurrencyId("");
            }}
            options={bankRoles.map((value) => ({
              value,
              label: roles[value],
            }))}
          />
        </label>
      )}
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
      {banking && (
        <label className={settingsFormStyles.label}>
          {ru ? "Валюта" : "Currency"}
          <Select
            ui="shadcn"
            aria-label={ru ? "Валюта" : "Currency"}
            placeholder={ru ? "Выберите валюту" : "Select a currency"}
            value={currency?.id ?? ""}
            onValueChange={setCurrencyId}
            disabled={pending || !wallet}
            options={walletCurrencies.map(({ id, code, title }) => ({
              value: id,
              label: formatCurrencyLabel(code, title),
            }))}
          />
        </label>
      )}
      {role === "work-funding" && (
        <p className="text-sm text-muted-foreground sm:col-span-2">
          {ru
            ? "Для оплаты работ нужен счёт в USD. Владельцы магазина смогут распоряжаться деньгами на этом счёте."
            : "Work payments require a USD account. Store owners will have access to the funds in this account."}
        </p>
      )}
      {role && !eligibleWallets.length && (
        <p
          role="status"
          className="text-sm text-muted-foreground sm:col-span-2"
        >
          {ru
            ? "В выбранном источнике нет подходящих счетов."
            : "This source has no eligible accounts."}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive sm:col-span-2">
          {ru ? "Не удалось назначить счёт." : "Could not assign the account."}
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
  );
}
