"use client";
import { Button } from "@sps/shared-ui-shadcn/button";
import { Checkbox } from "@sps/shared-ui-shadcn/checkbox";
import { RadioGroup, RadioGroupItem } from "@sps/shared-ui-shadcn/radio-group";
import { useId, useState } from "react";
import { api } from "@sps/rbac/models/subject/sdk/client";
import type {
  IAccountWallet,
  IWalletCommand,
  IWalletOverview,
} from "@sps/rbac/models/subject/sdk/model";
import { Select } from "@sps/ui-adapter";

export function AccountPolicy({
  wallet,
  subjectId,
  currencies,
  servicingBanks,
  language,
  onSuccess,
}: {
  wallet?: IAccountWallet;
  subjectId: string;
  currencies: IWalletOverview["currencies"];
  servicingBanks: { id: string; title: string }[];
  language: string;
  onSuccess: () => void;
}) {
  const ru = language === "ru";
  const currencyGroupId = useId();
  const [creating, setCreating] = useState(!wallet);
  const own = wallet?.ownerId === subjectId;
  const policyCurrencies =
    wallet?.allowedCurrencyIds ??
    wallet?.balances.map((b) => b.currencyId) ??
    [];
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState<"single" | "multi">(
    wallet?.mode ?? "single",
  );
  const [ids, setIds] = useState<string[]>(policyCurrencies);
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const [bank, setBank] = useState(wallet?.bank?.id ?? "");
  const [delegate, setDelegate] = useState("");
  const [grant, setGrant] = useState("grant");
  async function submit(
    command: Extract<
      IWalletCommand,
      {
        operation:
          "create" | "policy" | "assign" | "endAssignment" | "delegate";
      }
    >,
  ) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      await api.walletCommand({ id: subjectId, data: command });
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
  const currencyChoices = currencies.map(({ id, code }) => {
    const controlId = currencyGroupId + "-" + id;
    const selected = ids.includes(id);
    return (
      <label
        key={id}
        htmlFor={controlId}
        data-selected={selected}
        className="inline-flex min-h-11 max-w-full cursor-pointer items-center gap-2 rounded-md border border-[#a6b0a7] px-3 py-2 has-focus-visible:ring-2 has-focus-visible:ring-[#476341] data-[selected=true]:border-[#476341] data-[selected=true]:bg-[#eef4e8]"
      >
        {mode === "single" ? (
          <RadioGroupItem id={controlId} value={id} className="shrink-0" />
        ) : (
          <Checkbox
            id={controlId}
            checked={selected}
            onCheckedChange={(checked) =>
              setIds((previous) =>
                checked === true
                  ? [...previous, id]
                  : previous.filter((value) => value !== id),
              )
            }
          />
        )}
        <span className="min-w-0 break-all">{code}</span>
      </label>
    );
  });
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
        <Button
          variant="ghost"
          type="button"
          className="w-fit rounded-md border px-3 py-2 text-sm"
          onClick={() => {
            setCreating(!creating);
            setTitle("");
            setIds(creating ? policyCurrencies : []);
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
        </Button>
      )}
      {(creating || own) && (
        <form
          className="my-4 grid max-w-xl gap-3 text-sm"
          onSubmit={(e) => {
            e.preventDefault();
            void submit(
              creating || !wallet
                ? {
                    operation: "create",
                    title: title.trim(),
                    mode,
                    currencyIds: ids,
                  }
                : {
                    operation: "policy",
                    walletId: wallet.id,
                    mode,
                    currencyIds: ids,
                  },
            );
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
              {
                value: "single",
                label: ru ? "Одна валюта" : "Single currency",
              },
              {
                value: "multi",
                label: ru ? "Несколько валют" : "Multiple currencies",
              },
            ]}
          />
          <fieldset>
            <legend id={currencyGroupId}>
              {ru ? "Разрешённые валюты" : "Allowed currencies"}
            </legend>
            {mode === "single" ? (
              <RadioGroup
                aria-labelledby={currencyGroupId}
                value={ids[0] ?? ""}
                onValueChange={(id) => setIds([id])}
                className="mt-2 flex flex-wrap gap-2"
              >
                {currencyChoices}
              </RadioGroup>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">{currencyChoices}</div>
            )}
          </fieldset>
          <Button
            variant="ghost"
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
          </Button>
        </form>
      )}
      {wallet && own && !creating && (
        <>
          <form
            className="grid max-w-xl gap-2 text-sm"
            onSubmit={(e) => {
              e.preventDefault();
              void submit({
                operation: "assign",
                role: "servicing",
                storeId: bank.trim(),
                walletId: wallet.id,
              });
            }}
          >
            <label>
              {ru ? "Обслуживающий банк" : "Servicing bank"}
              <Select
                ui="shadcn"
                aria-label={ru ? "Обслуживающий банк" : "Servicing bank"}
                value={bank}
                onValueChange={setBank}
                options={servicingBanks.map((b) => ({
                  value: b.id,
                  label: b.title,
                }))}
              />
            </label>
            <Button
              variant="ghost"
              className="w-fit rounded-md border px-3 py-2"
              disabled={busy || !bank.trim() || bank.trim() === wallet.bank?.id}
            >
              {ru ? "Подключить банк" : "Connect bank"}
            </Button>
          </form>
          {wallet.bank?.assignmentId && (
            <Button
              type="button"
              className="mt-2 w-fit rounded-md"
              variant="outline"
              disabled={busy}
              onClick={() => {
                if (wallet.bank?.assignmentId)
                  void submit({
                    operation: "endAssignment",
                    walletId: wallet.id,
                    storeId: wallet.bank.id,
                    id: wallet.bank.assignmentId,
                  });
              }}
            >
              {ru ? "Отключить обслуживание" : "Disconnect servicing bank"}
            </Button>
          )}
          <form
            className="mt-5 grid max-w-xl gap-2 text-sm"
            onSubmit={(e) => {
              e.preventDefault();
              void submit({
                operation: "delegate",
                walletId: wallet.id,
                subjectId: delegate.trim(),
                granted: grant === "grant",
              });
            }}
          >
            <label>
              {ru ? "ID представителя" : "Representative ID"}
              <input
                required
                className="mt-1 h-11 w-full rounded-md border px-3"
                value={delegate}
                onChange={(e) => setDelegate(e.target.value)}
              />
            </label>
            <Select
              ui="shadcn"
              aria-label={
                ru ? "Полномочие представителя" : "Representative access"
              }
              value={grant}
              onValueChange={setGrant}
              options={[
                {
                  value: "grant",
                  label: ru
                    ? "Разрешить операции по счёту"
                    : "Authorize account operations",
                },
                {
                  value: "revoke",
                  label: ru ? "Отозвать полномочие" : "Revoke authorization",
                },
              ]}
            />
            <Button
              className="w-fit rounded-md"
              variant="outline"
              disabled={busy}
            >
              {ru ? "Сохранить полномочие" : "Save authorization"}
            </Button>
          </form>
        </>
      )}
      {message && (
        <p role="status" className="mt-3 break-words text-sm">
          {message}
        </p>
      )}
    </details>
  );
}
