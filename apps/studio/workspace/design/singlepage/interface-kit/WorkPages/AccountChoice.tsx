import { useId, useState } from "react";
import { Icon, kit, Surface } from "../primitives";

const accounts = [
  { title: "Личный", currency: "RUB", balance: "28 740,50" },
  { title: "Студия керамики", currency: "EUR", balance: "360,00" },
  { title: "Новый проект", currency: "USD", balance: "0,00" },
];

export function AccountChoice() {
  const [index, setIndex] = useState(0);
  const account = accounts[index];
  const group = useId();

  return (
    <div className="@container/accounts">
      <div className="grid min-w-0 gap-4 @[34rem]/accounts:grid-cols-2">
        <fieldset className="min-w-0">
          <legend className="sr-only">Выберите счёт</legend>
          <Surface className="flex h-full flex-col divide-y divide-[var(--workspace-brand-line)]">
            {accounts.map(({ title, currency }, i) => (
              <label
                key={currency}
                className="flex min-h-11 flex-1 cursor-pointer items-center gap-3 px-5 py-4 hover:bg-[var(--workspace-brand-background)] has-[:checked]:bg-[var(--workspace-brand-background)] has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-[var(--workspace-brand-focus)]"
              >
                <input
                  type="radio"
                  name={group}
                  checked={index === i}
                  onChange={() => setIndex(i)}
                  className="size-5 shrink-0 accent-[var(--workspace-brand-primary)]"
                />
                <span className="min-w-0 text-sm font-medium [overflow-wrap:anywhere]">
                  {title}
                </span>
                <span className={`ms-auto text-xs ${kit.muted}`}>
                  {currency}
                </span>
              </label>
            ))}
          </Surface>
        </fieldset>
        <Surface
          aria-live="polite"
          aria-atomic="true"
          className="flex flex-col justify-between gap-5 p-5"
        >
          <div className="flex items-center gap-2 text-sm font-medium">
            <Icon name="wallet" size={16} className={kit.muted} />{" "}
            {account.title}
          </div>
          <div className="grid gap-1">
            <span className={`text-xs ${kit.muted}`}>Доступно</span>
            <span className="text-2xl font-semibold leading-7 tabular-nums [overflow-wrap:anywhere]">
              {account.balance} {account.currency}
            </span>
          </div>
          <p className={`flex items-center gap-2 text-xs ${kit.muted}`}>
            <Icon name="check-circle" size={14} /> Выбранный счёт
          </p>
        </Surface>
      </div>
    </div>
  );
}
