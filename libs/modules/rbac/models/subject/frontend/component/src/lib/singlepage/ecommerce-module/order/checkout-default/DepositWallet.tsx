"use client";

import { Select } from "@sps/ui-adapter";

export interface IDepositWallet {
  id: string;
  title: string;
}

export function selectedDepositWallet(
  wallets: IDepositWallet[] | undefined,
  selectedId: string,
) {
  return wallets?.length === 1
    ? wallets[0]
    : wallets?.find(({ id }) => id === selectedId);
}

export function DepositWallet({
  wallets,
  selectedId,
  onChange,
  language,
  loading,
}: {
  wallets: IDepositWallet[];
  selectedId: string;
  onChange: (value: string) => void;
  language: string;
  loading?: boolean;
}) {
  const ru = language === "ru";
  return (
    <div className="space-y-2 text-sm">
      <label className="grid gap-1 font-medium">
        {ru ? "Кошелёк для зачисления RUB" : "Wallet to receive RUB"}
        <Select
          ui="shadcn"
          aria-label={
            ru ? "Кошелёк для зачисления RUB" : "Wallet to receive RUB"
          }
          required
          disabled={wallets.length < 2}
          className="min-h-10 rounded-md bg-background"
          value={selectedDepositWallet(wallets, selectedId)?.id ?? ""}
          onValueChange={onChange}
          placeholder={ru ? "Выберите кошелёк" : "Choose a wallet"}
          options={wallets.map(({ id, title }) => ({
            value: id,
            label: title,
          }))}
        />
      </label>
      <p className="text-muted-foreground" role="status">
        {loading
          ? ru
            ? "Загружаем кошельки…"
            : "Loading wallets…"
          : wallets.length
            ? ru
              ? "Рубли поступят после подтверждения платежа."
              : "RUB will be credited after payment confirmation."
            : ru
              ? "Нет подходящего рублёвого кошелька в банке продавца."
              : "No eligible RUB wallet at the seller’s bank."}
      </p>
      <a className="underline" href={`/${language}/rbac/subjects/wallets`}>
        {ru ? "Управление кошельками" : "Manage wallets"}
      </a>
    </div>
  );
}
