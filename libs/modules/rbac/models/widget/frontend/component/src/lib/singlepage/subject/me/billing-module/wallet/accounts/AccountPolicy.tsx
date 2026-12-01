"use client";
import { useState } from "react";
import { api } from "@sps/rbac/models/subject/sdk/client";
import type {
  IAccountWallet,
  IWalletOverview,
} from "@sps/rbac/models/subject/sdk/model";
import { Select } from "@sps/ui-adapter";

export function AccountPolicy({
  wallet,
  subjectId,
  currencies,
  language,
  onSuccess,
}: {
  wallet?: IAccountWallet;
  subjectId: string;
  currencies: IWalletOverview["currencies"];
  language: string;
  onSuccess: () => void;
}) {
  const ru = language === "ru";
  const [creating, setCreating] = useState(!wallet);
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState<"single" | "multi">(
    wallet?.mode ?? "single",
  );
  const [ids, setIds] = useState<string[]>(
    wallet?.balances.map((b) => b.currencyId) ?? [],
  );
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const [bank, setBank] = useState("");
  async function submit(assignBank: boolean) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (assignBank && wallet)
        await api.walletCommand({
          id: subjectId,
          data: {
            operation: "assign",
            role: "servicing",
            walletId: wallet.id,
            storeId: bank.trim(),
          },
        });
      else if (creating || !wallet)
        await api.walletCommand({
          id: subjectId,
          data: {
            operation: "create",
            title: title.trim(),
            mode,
            currencyIds: ids,
          },
        });
      else
        await api.walletCommand({
          id: subjectId,
          data: {
            operation: "policy",
            walletId: wallet.id,
            mode,
            currencyIds: ids,
          },
        });
      setMessage(ru ? "Сохранено." : "Saved.");
      onSuccess();
    } catch (e) {
      setMessage(
        e instanceof Error
          ? e.message
          : ru
            ? "Не удалось сохранить."
            : "Could not save.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      className="rounded-xl border border-[#dce2d8] bg-white p-4"
      open={!wallet || undefined}
    >
      <summary className="cursor-pointer font-semibold">
        {wallet
          ? ru
            ? "Настройки счёта"
            : "Account settings"
          : ru
            ? "Открыть счёт"
            : "Open an account"}
      </summary>
      {wallet && (
        <dl className="my-4 space-y-1 break-all text-sm">
          <div>
            {ru ? "Владелец" : "Owner"} · {wallet.ownerId}
          </div>
          <div>
            {ru ? "Номер счёта" : "Account ID"} · {wallet.id}
          </div>
          <div>
            {ru ? "Банк" : "Bank"} ·{" "}
            {wallet.bank?.title ?? (ru ? "Без банка" : "No bank")}
          </div>
        </dl>
      )}
      {wallet && (
        <button
          type="button"
          className="rounded-md border px-3 py-2 text-sm"
          onClick={() => {
            setCreating(!creating);
            setTitle("");
            setIds(creating ? wallet.balances.map((b) => b.currencyId) : []);
            setMode(creating ? (wallet.mode ?? "single") : "single");
            setMessage("");
          }}
        >
          {creating
            ? ru
              ? "Настроить выбранный счёт"
              : "Edit selected account"
            : ru
              ? "Открыть другой счёт"
              : "Open another account"}
        </button>
      )}
      <form
        className="my-4 grid max-w-xl gap-3 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(false);
        }}
      >
        {creating && (
          <label>
            {ru ? "Название счёта" : "Account name"}
            <input
              required
              maxLength={120}
              className="mt-1 h-11 w-full rounded-md border px-3"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
        )}
        <Select
          ui="shadcn"
          aria-label={ru ? "Режим счёта" : "Account mode"}
          value={mode}
          onValueChange={(v) => {
            setMode(v === "multi" ? "multi" : "single");
            if (v === "single") setIds(ids.slice(0, 1));
          }}
          options={[
            { value: "single", label: ru ? "Одна валюта" : "Single currency" },
            {
              value: "multi",
              label: ru ? "Несколько валют" : "Multiple currencies",
            },
          ]}
        />
        <fieldset>
          <legend>{ru ? "Разрешённые валюты" : "Allowed currencies"}</legend>
          <div className="mt-2 flex flex-wrap gap-3">
            {currencies.map((c) => (
              <label key={c.id} className="flex items-center gap-1">
                <input
                  type={mode === "single" ? "radio" : "checkbox"}
                  name="wallet-currency"
                  checked={ids.includes(c.id)}
                  onChange={(e) =>
                    setIds(
                      e.target.checked
                        ? mode === "single"
                          ? [c.id]
                          : [...ids, c.id]
                        : ids.filter((id) => id !== c.id),
                    )
                  }
                />
                {c.code}
              </label>
            ))}
          </div>
        </fieldset>
        <button
          type="submit"
          className="w-fit rounded-md bg-[#173b26] px-4 py-2 text-white disabled:opacity-45"
          disabled={busy || !ids.length}
        >
          {creating
            ? ru
              ? "Открыть счёт"
              : "Open account"
            : ru
              ? "Сохранить валюты"
              : "Save currencies"}
        </button>
      </form>
      {wallet && !creating && (
        <form
          className="grid max-w-xl gap-2 text-sm"
          onSubmit={(e) => {
            e.preventDefault();
            void submit(true);
          }}
        >
          <label>
            {ru ? "ID обслуживающего магазина" : "Servicing store ID"}
            <input
              className="mt-1 h-11 w-full rounded-md border px-3"
              required
              value={bank}
              onChange={(e) => setBank(e.target.value)}
            />
          </label>
          <button className="w-fit rounded-md border px-3 py-2" disabled={busy}>
            {ru ? "Подключить банк" : "Connect bank"}
          </button>
        </form>
      )}
      {message && (
        <p role="status" className="mt-3 break-words text-sm">
          {message}
        </p>
      )}
    </details>
  );
}
