"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Select } from "@sps/ui-adapter";

export interface IDepositWallet {
  id: string;
  title: string;
}

export function useDepositWalletSelection() {
  const requested = useSearchParams()?.get("depositWalletId") ?? "";
  const [choice, setChoice] = useState<{ requested: string; id: string }>();
  return [
    choice?.requested === requested ? choice.id : requested,
    (id: string) => setChoice({ requested, id }),
  ] as const;
}

export function selectedDepositWallet(
  wallets: IDepositWallet[] | undefined,
  selectedId: string,
) {
  return wallets?.find(({ id }) => id === selectedId);
}

export function DepositWallet({
  wallets,
  currencyCode,
  selectedId,
  onChange,
  language,
  loading,
}: {
  wallets: IDepositWallet[];
  currencyCode?: string;
  selectedId: string;
  onChange: (value: string) => void;
  language: string;
  loading?: boolean;
}) {
  const ru = language === "ru";
  const selected = selectedDepositWallet(wallets, selectedId);
  const label = ru ? "Счёт для зачисления" : "Receiving account";
  const currency = currencyCode ? " " + currencyCode : "";
  return (
    <div className="space-y-2 text-sm">
      {wallets.length > 0 && (
        <label className="grid gap-2 font-medium">
          {label}
          <Select
            ui="shadcn"
            aria-label={label}
            required
            className="min-h-12 rounded-xl bg-background"
            value={selected?.id ?? ""}
            onValueChange={onChange}
            placeholder={ru ? "Выберите счёт" : "Choose an account"}
            options={wallets.map(({ id, title }) => ({
              value: id,
              label: title + " ·· " + id.slice(-4),
            }))}
          />
        </label>
      )}
      <p className="text-muted-foreground" role="status">
        {loading
          ? ru
            ? "Загружаем кошельки…"
            : "Loading wallets…"
          : wallets.length && selectedId && !selected
            ? ru
              ? "Выбранный банк не обслуживает этот счёт. Выберите другой личный счёт."
              : "This account is unavailable at the selected bank. Choose another personal account."
            : wallets.length
              ? ru
                ? "Зачислим" +
                  (currency || " деньги") +
                  " после подтверждения платежа."
                : (currencyCode || "Funds") +
                  " will be credited after payment confirmation."
              : ru
                ? "Откройте настройки личного счёта и подключите его к банку, который продаёт пополнение."
                : "In your personal account settings, connect the account to the bank offering the deposit."}
      </p>
      {!loading && !wallets.length && (
        <a
          className="inline-flex min-h-11 items-center rounded-xl underline focus-visible:outline-2 focus-visible:outline-offset-2"
          href={`/${language}/rbac/subjects/billing-module/wallets`}
        >
          {ru ? "Управление кошельками" : "Manage wallets"}
        </a>
      )}
    </div>
  );
}
