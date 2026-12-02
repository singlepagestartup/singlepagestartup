"use client";
import { Button } from "@sps/shared-ui-shadcn/button";
import { useState } from "react";
import { api } from "@sps/rbac/models/subject/sdk/client";
import type { IWalletCommand } from "@sps/rbac/models/subject/sdk/model";
import { Select } from "@sps/ui-adapter";
import { BankOfferEditor } from "./BankOfferEditor";

export function StoreWalletSettings({
  subjectId,
  storeId,
  language,
}: {
  subjectId: string;
  storeId: string;
  language: string;
}) {
  const ru = language === "ru",
    overview = api.walletAccounts({ id: subjectId }),
    assigned = api.walletRead({
      id: subjectId,
      data: { operation: "storeAccounts", storeId },
    });
  const [walletId, setWallet] = useState(""),
    [currencyId, setCurrency] = useState("");
  const [role, setRole] =
    useState<Extract<IWalletCommand, { operation: "assign" }>["role"]>(
      "revenue",
    );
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
  const currencies =
    overview.data?.currencies.filter((c) => c.code !== "TOKEN") ?? [];
  const code = (id: string) =>
    overview.data?.currencies.find((c) => c.id === id)?.code ?? id;
  const allowed = (currencyId: string) =>
    role === "work-funding"
      ? code(currencyId) === "USD"
      : currencies.some((c) => c.id === currencyId);
  const wallets =
    overview.data?.wallets.filter(
      (w) =>
        w.ownerId === subjectId &&
        w.balances.some((b) => allowed(b.currencyId)),
    ) ?? [];
  const wallet = wallets.find((w) => w.id === walletId) ?? wallets[0];
  const balances = wallet?.balances.filter((b) => allowed(b.currencyId)) ?? [];
  const currency =
    balances.find((c) => c.currencyId === currencyId) ?? balances[0];
  async function save(
    command: Extract<IWalletCommand, { operation: "assign" | "endAssignment" }>,
    key: string,
  ) {
    if (busy) return;
    setBusy(key);
    setMessage("");
    try {
      await api.walletCommand({ id: subjectId, data: command });
      setMessage(ru ? "Назначение сохранено." : "Assignment saved.");
      void assigned.refetch();
    } catch (e) {
      setMessage(
        e instanceof Error
          ? e.message
          : ru
            ? "Не удалось изменить назначение."
            : "Could not change assignment.",
      );
    } finally {
      setBusy("");
    }
  }
  return (
    <section className="space-y-4 rounded-xl border bg-white p-5">
      <h2 className="text-xl font-semibold">
        {ru ? "Расчётные счета магазина" : "Store settlement accounts"}
      </h2>
      {assigned.isError ? (
        <p role="alert">
          {ru ? "Назначения недоступны." : "Assignments are unavailable."}
        </p>
      ) : (
        assigned.data
          ?.filter((a) => a.role !== "servicing")
          .map((a) => (
            <div
              key={a.id}
              className="flex flex-wrap items-center justify-between gap-2 border-b py-2 text-sm"
            >
              <span>
                {roles[a.role as keyof typeof roles]} ·{" "}
                {wallets.find((w) => w.id === a.walletId)?.title || a.walletId}{" "}
                {a.currencyId ? code(a.currencyId) : ""}
              </span>
              <Button
                variant="ghost"
                type="button"
                className="w-fit rounded-md border px-3 py-2"
                disabled={Boolean(busy)}
                onClick={() =>
                  void save(
                    {
                      operation: "endAssignment",
                      id: a.id,
                      walletId: a.walletId,
                      storeId,
                    },
                    a.id,
                  )
                }
              >
                {ru ? "Отключить" : "Disconnect"}
              </Button>
            </div>
          ))
      )}
      {!assigned.isPending &&
        !assigned.isError &&
        !assigned.data?.some((a) => a.role === "revenue") && (
          <p className="text-sm">
            {ru
              ? "Оплата с кошелька отключена. Для внешнего провайдера расчётный счёт не требуется."
              : "Wallet payments are off. External providers do not require a settlement account."}
          </p>
        )}
      {overview.data?.wallets.some((w) => w.ownerId === subjectId) ? (
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (wallet && currency)
              void save(
                {
                  operation: "assign",
                  storeId,
                  walletId: wallet.id,
                  currencyId: currency.currencyId,
                  role,
                },
                "new",
              );
          }}
        >
          <label className="grid gap-1 text-sm">
            {ru ? "Назначение" : "Purpose"}
            <Select
              ui="shadcn"
              aria-label={ru ? "Назначение" : "Purpose"}
              value={role}
              onValueChange={(v) => setRole(v as typeof role)}
              options={Object.entries(roles)
                .filter(([id]) => id !== "servicing")
                .map(([value, label]) => ({ value, label }))}
            />
          </label>
          <label className="grid gap-1 text-sm">
            {ru ? "Кошелёк магазина" : "Store wallet"}
            <Select
              ui="shadcn"
              aria-label={ru ? "Кошелёк магазина" : "Store wallet"}
              value={wallet?.id ?? ""}
              onValueChange={(v) => {
                setWallet(v);
                setCurrency("");
              }}
              options={wallets.map((w) => ({ label: w.title, value: w.id }))}
            />
          </label>
          <label className="grid gap-1 text-sm">
            {ru ? "Валюта" : "Currency"}
            <Select
              ui="shadcn"
              aria-label={ru ? "Валюта" : "Currency"}
              value={currency?.currencyId ?? ""}
              onValueChange={setCurrency}
              options={balances.map((b) => ({
                label: code(b.currencyId),
                value: b.currencyId,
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
            variant="ghost"
            className="self-end min-h-11 w-fit rounded-md bg-[#173b26] px-4 font-semibold text-white"
            disabled={Boolean(busy) || !currency}
          >
            {ru ? "Назначить счёт" : "Assign account"}
          </Button>
        </form>
      ) : (
        <p className="text-sm">
          {ru
            ? "Откройте кошелёк для расчётов магазина."
            : "Open a wallet for store payments."}
        </p>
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
