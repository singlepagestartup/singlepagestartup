"use client";
import { Button } from "@sps/shared-ui-shadcn/button";
import { Checkbox } from "@sps/shared-ui-shadcn/checkbox";
import { RadioGroup, RadioGroupItem } from "@sps/shared-ui-shadcn/radio-group";
import { useId, useState } from "react";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import type {
  IAccountWallet,
  IWalletOverview,
} from "@sps/rbac/models/subject/sdk/model";
import { Select } from "@sps/ui-adapter";

export function AccountPolicy({
  variant,
  wallet,
  subjectId,
  currencies,
  servicingBanks,
  language,
  onSuccess,
  allowAdditionalAccount = true,
}: {
  variant: string;
  wallet?: IAccountWallet;
  subjectId: string;
  currencies: IWalletOverview["currencies"];
  servicingBanks: { id: string; title: string }[];
  language: string;
  onSuccess: (createdWalletId?: string) => void;
  allowAdditionalAccount?: boolean;
}) {
  const ru = language === "ru";
  const currencyGroupId = useId();
  const [creating, setCreating] = useState(!wallet);
  const storeId = wallet?.storeId;
  const policyCurrencies = (
    wallet?.allowedCurrencyIds ??
    wallet?.balances.map((b) => b.currencyId) ??
    []
  ).filter((id) => currencies.some((c) => c.id === id));
  const initialCurrencies = currencies
    .filter((c) => ["RUB", "USD"].includes(c.code))
    .map((c) => c.id);
  const initialMode = initialCurrencies.length > 1 ? "multi" : "single";
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState<"single" | "multi">(
    wallet?.mode ?? initialMode,
  );
  const [ids, setIds] = useState<string[]>(
    wallet ? policyCurrencies : initialCurrencies,
  );
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const [bank, setBank] = useState(
    wallet?.bank?.id ??
      (servicingBanks.length === 1 ? servicingBanks[0].id : ""),
  );
  async function submit(
    save: () => Promise<{ id: string }>,
    newAccount = false,
  ) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await save();
      setMessage(ru ? "Сохранено." : "Saved.");
      if (newAccount) setCreating(false);
      onSuccess(newAccount ? result.id : undefined);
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
        data-module="billing"
        data-model="currency"
        data-id={id}
        data-variant={variant}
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
        <dl
          data-module="billing"
          data-model="wallet"
          data-id={wallet.id}
          data-variant={variant}
          className="my-4 space-y-1 break-all text-sm"
        >
          <div>
            {storeId ? (ru ? "Магазин" : "Store") : ru ? "Владелец" : "Owner"} ·{" "}
            {storeId ?? wallet.ownerId}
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
      {wallet && !storeId && allowAdditionalAccount && (
        <Button
          variant="ghost"
          type="button"
          className="w-fit rounded-md border px-3 py-2 text-sm"
          onClick={() => {
            setCreating(!creating);
            setTitle("");
            setIds(creating ? policyCurrencies : initialCurrencies);
            setMode(creating ? (wallet.mode ?? "single") : initialMode);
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
      {(creating || wallet?.actions.includes("currency-policy")) && (
        <form
          className="my-4 grid max-w-xl gap-3 text-sm"
          onSubmit={(e) => {
            e.preventDefault();
            const policy = { mode, currencyIds: ids };
            if (creating || !wallet) {
              void submit(
                () =>
                  subjectApi.createWallet({
                    id: subjectId,
                    data: { title: title.trim(), ...policy },
                  }),
                true,
              );
            } else {
              const data = { walletId: wallet.id, ...policy };
              void submit(() =>
                storeId
                  ? subjectApi.updateStoreWalletCurrencyPolicy({
                      id: subjectId,
                      data: { ...data, storeId },
                    })
                  : subjectApi.updateWalletCurrencyPolicy({
                      id: subjectId,
                      data,
                    }),
              );
            }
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
      {wallet && !creating && (
        <>
          {wallet.actions.includes("servicing") && (
            <form
              className="grid max-w-xl gap-2 text-sm"
              onSubmit={(e) => {
                e.preventDefault();
                const data = { walletId: wallet.id, bankId: bank.trim() };
                void submit(() =>
                  storeId
                    ? subjectApi.startStoreWalletServicing({
                        id: subjectId,
                        data: { ...data, storeId },
                      })
                    : subjectApi.startWalletServicing({ id: subjectId, data }),
                );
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
                disabled={
                  busy || !bank.trim() || bank.trim() === wallet.bank?.id
                }
              >
                {ru ? "Подключить банк" : "Connect bank"}
              </Button>
            </form>
          )}
          {wallet.actions.includes("servicing-end") &&
            wallet.bank?.assignmentId && (
              <Button
                type="button"
                className="mt-2 w-fit rounded-md"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  if (!wallet.bank?.assignmentId) return;
                  const data = {
                    walletId: wallet.id,
                    assignmentId: wallet.bank.assignmentId,
                  };
                  void submit(() =>
                    storeId
                      ? subjectApi.endStoreWalletServicing({
                          id: subjectId,
                          data: { ...data, storeId },
                        })
                      : subjectApi.endWalletServicing({ id: subjectId, data }),
                  );
                }}
              >
                {ru ? "Отключить обслуживание" : "Disconnect servicing bank"}
              </Button>
            )}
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
