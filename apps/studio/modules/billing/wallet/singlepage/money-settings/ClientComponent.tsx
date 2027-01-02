"use client";

import { Component as Currency } from "../../../currency";
import { variant, type IComponentProps } from "./interface";
import { useId, useState } from "react";
import { Button } from "@sps/shared-ui-shadcn/button";
import { SearchMultiSelect } from "@sps/shared-ui-shadcn/select/SearchMultiSelect";
import { AccountSelect } from "../../shared/AccountSelect";
import { banks, currencies, type Wallet } from "../../fixtures";
import { styles } from "../../shared/styles";

const row =
  "grid min-w-0 gap-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end";
const action = "min-h-11 w-fit rounded-xl";
export function Component({
  wallet,
  language,
  onSave,
  onClose,
}: IComponentProps) {
  const en = language === "en";
  const id = useId();
  const [title, setTitle] = useState(wallet?.title ?? "");
  const [bank, setBank] = useState(wallet?.bank ?? "");
  const [codes, setCodes] = useState(
    wallet?.balances.map((balance) => balance.code) ?? ["RUB"],
  );
  const [error, setError] = useState("");
  const options = currencies.map(({ code, ...names }) => ({
    id: code,
    label: code + " · " + names[language],
  }));
  const name = (
    <label className="grid min-w-0 gap-2 font-medium">
      {en ? "Account name" : "Название счёта"}
      <input
        maxLength={120}
        className="min-h-12 w-full min-w-0 rounded-xl border border-input bg-background px-3 font-normal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        value={title}
        placeholder={en ? "Enter an account name" : "Введите название"}
        aria-invalid={Boolean(error && !title.trim())}
        aria-describedby={error ? id : undefined}
        onChange={(event) => {
          setError("");
          setTitle(event.target.value);
        }}
      />
    </label>
  );
  function save(next: Wallet) {
    setError("");
    onSave(next);
  }
  return (
    <section
      data-module="billing"
      data-model="wallet"
      data-variant={variant}
      data-ds-block="billing.wallet.money-settings"
      data-id={wallet?.id}
      className={styles.panel + " grid gap-5"}
    >
      {wallet && (
        <h2 className="text-xl font-semibold">
          {en ? "Account settings" : "Настройки счёта"}
        </h2>
      )}
      <div className="grid min-w-0 max-w-2xl gap-5">
        {wallet && (
          <>
            <form
              className={row}
              onSubmit={(event) => {
                event.preventDefault();
                if (title.trim()) save({ ...wallet, title: title.trim() });
              }}
            >
              {name}
              <Button
                type="submit"
                className={action}
                disabled={!title.trim() || title.trim() === wallet.title}
              >
                {en ? "Save name" : "Сохранить название"}
              </Button>
            </form>
            <form
              className={row + " border-t border-border pt-5"}
              onSubmit={(event) => {
                event.preventDefault();
                if (bank) save({ ...wallet, bank });
              }}
            >
              <label className="grid min-w-0 gap-2 font-medium">
                {en ? "Servicing bank" : "Обслуживающий банк"}
                <AccountSelect
                  aria-label={en ? "Servicing bank" : "Обслуживающий банк"}
                  className="min-h-12 w-full rounded-xl font-normal"
                  placeholder={en ? "Choose a bank" : "Выберите банк"}
                  value={bank}
                  onValueChange={setBank}
                  options={banks.map((b) => ({
                    value: b.id,
                    label: b[language],
                  }))}
                />
              </label>
              <Button
                type="submit"
                className={action}
                disabled={!bank || bank === wallet.bank}
              >
                {wallet.bank
                  ? en
                    ? "Change bank"
                    : "Сменить банк"
                  : en
                    ? "Connect bank"
                    : "Подключить банк"}
              </Button>
            </form>
          </>
        )}
        <form
          className={
            "grid min-w-0 gap-3 text-sm " +
            (wallet ? "border-t border-border pt-5" : "max-w-xl")
          }
          onSubmit={(event) => {
            event.preventDefault();
            if (!wallet && !title.trim())
              return setError(
                en ? "Enter an account name." : "Введите название счёта.",
              );
            if (!codes.length) return;
            const previous = wallet ?? {
              id: crypto.randomUUID(),
              title: title.trim(),
              bank: "",
              history: [],
              balances: [],
            };
            save({
              ...previous,
              balances: codes.map(
                (code) =>
                  previous.balances.find((b) => b.code === code) ?? {
                    code,
                    available: 0n,
                    reserved: 0n,
                  },
              ),
            });
          }}
        >
          {!wallet && name}
          <fieldset className="min-w-0">
            <legend className="mb-2 font-medium">
              {en ? "Account currencies" : "Валюты счёта"}
            </legend>
            <SearchMultiSelect
              language={language}
              label={en ? "Choose currencies" : "Выбрать валюты"}
              searchLabel={
                en ? "Search by code or name" : "Поиск по коду или названию"
              }
              maxSelected={256}
              selected={options.filter((item) => codes.includes(item.id))}
              onChange={(items) => {
                const next = items.map((item) => item.id);
                if (
                  wallet?.assignments?.some(
                    (item) => !next.includes(item.code),
                  ) ||
                  wallet?.balances.some(
                    (b) =>
                      !next.includes(b.code) && (b.available || b.reserved),
                  )
                ) {
                  setError(
                    en
                      ? "You cannot remove a currency with a balance or assignment."
                      : "Нельзя отключить валюту с остатком или назначением.",
                  );
                  return;
                }
                setError("");
                setCodes(next);
              }}
              usePage={({ search, offset, limit }) => {
                const matches = options.filter((item) =>
                  item.label.toLowerCase().includes(search.toLowerCase()),
                );
                return {
                  items: matches.slice(offset, offset + limit),
                  total: matches.length,
                  loading: false,
                  error: false,
                  retry: () => {},
                };
              }}
              renderSelected={(item) => (
                <Currency
                  variant="money-label"
                  code={item.id}
                  label={item.label}
                />
              )}
            />
          </fieldset>
          {error && (
            <p role="alert" id={id} className="text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <Button className={action} type="submit" disabled={!codes.length}>
              {wallet
                ? en
                  ? "Save currencies"
                  : "Сохранить валюты"
                : en
                  ? "Create account"
                  : "Создать счёт"}
            </Button>
            {!wallet && (
              <button
                className={styles.secondary}
                type="button"
                onClick={onClose}
              >
                {en ? "Cancel" : "Отмена"}
              </button>
            )}
          </div>
        </form>
      </div>
    </section>
  );
}
