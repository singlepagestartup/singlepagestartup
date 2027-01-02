"use client";

import { variant, type IComponentProps } from "./interface";
import { useId, useRef, useState } from "react";
import { currencies } from "../../fixtures";
import { styles } from "../../shared/styles";

export function Component({ language, wallets, onCreate }: IComponentProps) {
  const en = language === "en";
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [code, setCode] = useState("");
  const choices = currencies.filter(
    (c) =>
      !wallets.some((w) =>
        w.assignments?.some((b) => b.role === "revenue" && b.code === c.code),
      ),
  );
  const title = en ? "Create account" : "Создать счёт";
  return (
    <div
      data-module="billing"
      data-model="wallet"
      data-variant={variant}
      data-ds-block="billing.wallet.money-create-revenue"
      className="contents"
    >
      <button
        type="button"
        className={styles.primary}
        onClick={() => dialog.current?.showModal()}
      >
        {title}
      </button>
      <dialog
        className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-card p-6 text-foreground backdrop:bg-foreground/30"
        ref={dialog}
        aria-labelledby={id}
      >
        <form
          className="grid gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            if (!choices.some((choice) => choice.code === code)) return;
            dialog.current?.close();
            onCreate({
              id: crypto.randomUUID().slice(0, 8),
              bank: "",
              title: (en ? "Revenue" : "Выручка") + " · " + code,
              assignments: [{ code, role: "revenue" }],
              balances: [{ code, available: 0n, reserved: 0n }],
              history: [],
            });
          }}
        >
          <div className="grid gap-1">
            <h3 id={id} className="text-xl font-semibold">
              {title}
            </h3>
            <p className="text-sm text-muted-foreground">
              {choices.length
                ? en
                  ? "Payments in the selected currency will go to this account."
                  : "Платежи покупателей в выбранной валюте будут поступать на этот счёт."
                : en
                  ? "No currencies available for a new account."
                  : "Нет доступных валют для нового счёта."}
            </p>
          </div>
          {choices.length > 0 && (
            <label className="grid gap-2 text-sm font-medium">
              {en ? "Payment currency" : "Валюта платежей"}
              <select
                required
                value={code}
                className={styles.field}
                onChange={(event) => setCode(event.target.value)}
              >
                <option value="">
                  {en ? "Select a currency" : "Выберите валюту"}
                </option>
                {choices.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} · {c[language]}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              className={styles.secondary}
              onClick={() => dialog.current?.close()}
            >
              {en ? "Cancel" : "Отмена"}
            </button>
            {choices.length > 0 && (
              <button type="submit" className={styles.primary} disabled={!code}>
                {title}
              </button>
            )}
          </div>
        </form>
      </dialog>
    </div>
  );
}
