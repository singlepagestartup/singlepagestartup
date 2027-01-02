"use client";
import { formatCurrencyLabel } from "@sps/shared-frontend-client-utils";
import { Button } from "@sps/shared-ui-shadcn/button";
import {
  SearchMultiSelect,
  type ISearchSelectOption,
  type ISearchSelectQuery,
} from "@sps/shared-ui-shadcn/select";
import { useCallback, useMemo, useState } from "react";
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
  onDenied,
}: {
  variant: string;
  wallet?: IAccountWallet;
  subjectId: string;
  currencies: IWalletOverview["currencies"];
  servicingBanks: { id: string; title: string }[];
  language: string;
  onSuccess: (createdWalletId?: string) => void;
  onDenied?: (message: string) => void;
}) {
  const ru = language === "ru";
  const creating = !wallet;
  const storeId = wallet?.storeId;
  const [title, setTitle] = useState(wallet?.title ?? "");
  const [ids, setIds] = useState<string[]>(() =>
    currencies
      .filter((currency) =>
        wallet
          ? wallet.currencyIds.includes(currency.id)
          : ["RUB", "USD"].includes(currency.code),
      )
      .map((currency) => currency.id),
  );
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const banks =
    wallet?.bank && !servicingBanks.some(({ id }) => id === wallet.bank?.id)
      ? [wallet.bank, ...servicingBanks]
      : servicingBanks;
  const [bank, setBank] = useState(wallet?.bank?.id ?? "");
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

      onSuccess(newAccount ? result.id : undefined);
    } catch (e) {
      const status = (e as { status?: number } | null)?.status;
      if (status === 401 || status === 403) {
        const error = ru
          ? "Сервер отклонил изменение настроек счёта. Доступ запрещён."
          : "Access denied when changing these account settings.";
        if (onDenied) onDenied(error);
        else setMessage(error);
        return;
      }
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
  const options = useMemo(
    () =>
      currencies.map(({ id, code, title }) => {
        const display = formatCurrencyLabel(code, title);
        const label =
          display === code &&
          title &&
          title.toLowerCase() !== code.toLowerCase()
            ? code + " · " + title
            : display;
        return {
          id,
          label,
          keywords: [code, title, display].join(" ").toLowerCase(),
        };
      }),
    [currencies],
  );
  function getPage({ search, offset, limit }: ISearchSelectQuery) {
    const query = search.toLowerCase();
    const matches = options.filter(({ keywords }) => keywords.includes(query));
    return {
      items: matches.slice(offset, offset + limit),
      total: matches.length,
      loading: false,
      error: false,
      retry: () => {},
    };
  }
  const selectCurrencies = useCallback((items: ISearchSelectOption[]) => {
    setIds(items.map(({ id }) => id));
  }, []);
  return (
    <section className="grid min-w-0 max-w-2xl gap-5">
      {wallet && (
        <form
          className="grid min-w-0 gap-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            const data = { title: title.trim() };
            if (!data.title || data.title === wallet.title) return;
            void submit(() =>
              storeId
                ? subjectApi.ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTitleUpdate(
                    {
                      id: subjectId,
                      ecommerceModuleStoreId: storeId,
                      billingModuleWalletId: wallet.id,
                      data,
                    },
                  )
                : subjectApi.billingModuleWalletFindByIdTitleUpdate({
                    id: subjectId,
                    billingModuleWalletId: wallet.id,
                    data,
                  }),
            );
          }}
        >
          <label className="grid min-w-0 gap-2 font-medium">
            {ru ? "Название счёта" : "Account name"}
            <input
              required
              maxLength={120}
              className="min-h-12 w-full min-w-0 rounded-xl border border-input focus-visible:outline-2 focus-visible:outline-offset-2 bg-background px-3 font-normal"
              placeholder={ru ? "Введите название" : "Enter an account name"}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <Button
            type="submit"
            className="min-h-11 w-fit rounded-xl"
            disabled={busy || !title.trim() || title.trim() === wallet.title}
          >
            {ru ? "Сохранить название" : "Save name"}
          </Button>
        </form>
      )}
      {wallet && banks.length > 0 && (
        <form
          className="grid min-w-0 gap-3 border-t pt-5 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            const data = { bankId: bank.trim() };
            void submit(() =>
              storeId
                ? subjectApi.ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdServicingStart(
                    {
                      id: subjectId,
                      ecommerceModuleStoreId: storeId,
                      billingModuleWalletId: wallet.id,
                      data,
                    },
                  )
                : subjectApi.billingModuleWalletFindByIdServicingStart({
                    id: subjectId,
                    billingModuleWalletId: wallet.id,
                    data,
                  }),
            );
          }}
        >
          <label className="grid min-w-0 gap-2 font-medium">
            {ru ? "Обслуживающий банк" : "Servicing bank"}
            <Select
              ui="shadcn"
              className="min-h-12 rounded-xl"
              aria-label={ru ? "Обслуживающий банк" : "Servicing bank"}
              placeholder={ru ? "Выберите банк" : "Choose a bank"}
              value={bank}
              onValueChange={setBank}
              options={banks.map((b) => ({
                value: b.id,
                label: b.title,
              }))}
            />
          </label>
          <Button
            type="submit"
            className="min-h-11 w-fit rounded-xl"
            disabled={busy || !bank.trim() || bank.trim() === wallet.bank?.id}
          >
            {wallet.bank
              ? ru
                ? "Сменить банк"
                : "Change bank"
              : ru
                ? "Подключить банк"
                : "Connect bank"}
          </Button>
        </form>
      )}
      <form
        className={
          creating
            ? "grid min-w-0 max-w-xl gap-3 text-sm"
            : "grid min-w-0 gap-3 border-t pt-5 text-sm"
        }
        onSubmit={(e) => {
          e.preventDefault();
          const data = { currencyIds: ids };
          if (creating || !wallet) {
            void submit(
              () =>
                subjectApi.billingModuleWalletCreate({
                  id: subjectId,
                  data: { title: title.trim(), ...data },
                }),
              true,
            );
          } else {
            void submit(() =>
              storeId
                ? subjectApi.ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdCurrencyPolicyUpdate(
                    {
                      id: subjectId,
                      ecommerceModuleStoreId: storeId,
                      billingModuleWalletId: wallet.id,
                      data,
                    },
                  )
                : subjectApi.billingModuleWalletFindByIdCurrencyPolicyUpdate({
                    id: subjectId,
                    billingModuleWalletId: wallet.id,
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
              className="mt-2 min-h-12 w-full rounded-xl border border-input bg-background px-3 focus-visible:outline-2 focus-visible:outline-offset-2"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
        )}
        <fieldset className="min-w-0">
          <legend className="font-medium">
            {ru ? "Валюты счёта" : "Account currencies"}
          </legend>
          <div className="mt-2">
            <SearchMultiSelect
              language={language}
              label={ru ? "Выбрать валюты" : "Choose currencies"}
              searchLabel={
                ru ? "Поиск по коду или названию" : "Search by code or name"
              }
              disabled={busy}
              maxSelected={256}
              selected={options.filter(({ id }) => ids.includes(id))}
              onChange={selectCurrencies}
              usePage={getPage}
              renderSelected={({ id, label }) => (
                <span
                  data-module="billing"
                  data-model="currency"
                  data-id={id}
                  data-variant={variant}
                  className="min-w-0 truncate"
                  title={label}
                >
                  {label}
                </span>
              )}
            />
          </div>
        </fieldset>
        <Button
          type="submit"
          className="min-h-11 w-fit rounded-xl"
          disabled={busy || !ids.length}
        >
          {creating
            ? ru
              ? "Создать счёт"
              : "Create account"
            : ru
              ? "Сохранить валюты"
              : "Save currencies"}
        </Button>
      </form>
      {message && (
        <p role="status" className="mt-3 break-words text-sm">
          {message}
        </p>
      )}
    </section>
  );
}
