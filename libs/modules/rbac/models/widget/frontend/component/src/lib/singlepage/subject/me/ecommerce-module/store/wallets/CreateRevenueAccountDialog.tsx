"use client";
import { formatCurrencyLabel } from "@sps/shared-frontend-client-utils";

import type { IWalletOverview } from "@sps/rbac/models/subject/sdk/model";
import { Button } from "@sps/shared-ui-shadcn/button";
import {
  Dialog,
  DialogTrigger,
  SettingsDialogContent,
  SettingsDialogHeader,
} from "@sps/shared-ui-shadcn/dialog";
import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import { Select } from "@sps/ui-adapter";
import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";

interface ICreateRevenueAccountDialogProps {
  language: string;
  currencies: IWalletOverview["currencies"];
  onCreate: (currencyId: string) => Promise<void>;
}

export function CreateRevenueAccountDialog({
  language,
  currencies,
  onCreate,
}: ICreateRevenueAccountDialogProps) {
  const ru = language === "ru";
  const title = ru ? "Создать счёт" : "Create account";
  const [open, setOpen] = useState(false);
  const [currencyId, setCurrencyId] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const currency = currencies.find((item) => item.id === currencyId);

  function changeOpen(next: boolean) {
    if (pending) return;
    setOpen(next);
    setCurrencyId("");
    setError(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!currency || pending) return;
    setPending(true);
    setError(false);
    try {
      await onCreate(currency.id);
      setCurrencyId("");
      setOpen(false);
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button type="button" className={settingsFormStyles.primary}>
          <Plus aria-hidden="true" className="size-4" />
          {title}
        </Button>
      </DialogTrigger>
      <SettingsDialogContent
        className="sm:max-w-md"
        closeLabel={ru ? "Закрыть" : "Close"}
      >
        <SettingsDialogHeader
          title={title}
          description={
            ru
              ? "Платежи покупателей в выбранной валюте будут поступать на этот счёт."
              : "Customer payments in the selected currency will go to this account."
          }
        />
        {currencies.length ? (
          <form className="grid gap-4" onSubmit={submit}>
            <label className={settingsFormStyles.label}>
              {ru ? "Валюта платежей" : "Payment currency"}
              <Select
                ui="shadcn"
                aria-label={ru ? "Валюта платежей" : "Payment currency"}
                placeholder={ru ? "Выберите валюту" : "Select a currency"}
                value={currency?.id ?? ""}
                onValueChange={setCurrencyId}
                contentClassName="z-[80]"
                className={settingsFormStyles.field}
                disabled={pending}
                options={currencies.map(({ id, code, title }) => ({
                  label: formatCurrencyLabel(code, title),
                  value: id,
                }))}
              />
            </label>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {ru
                  ? "Не удалось создать счёт."
                  : "Could not create the account."}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-3">
              <Button
                variant="outline"
                type="button"
                disabled={pending}
                onClick={() => changeOpen(false)}
                className={settingsFormStyles.secondary}
              >
                {ru ? "Отмена" : "Cancel"}
              </Button>
              <Button
                type="submit"
                disabled={pending || !currency}
                className={settingsFormStyles.primary}
              >
                {pending ? (ru ? "Создаём…" : "Creating…") : title}
              </Button>
            </div>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">
            {ru
              ? "Нет доступных валют для нового счёта."
              : "There are no available currencies for a new account."}
          </p>
        )}
      </SettingsDialogContent>
    </Dialog>
  );
}
