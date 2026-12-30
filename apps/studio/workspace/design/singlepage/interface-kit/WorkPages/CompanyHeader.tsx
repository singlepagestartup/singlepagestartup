import { useId, useRef, useState } from "react";
import { Button, Icon, kit, Surface } from "../primitives";

export function CompanyHeader() {
  const [creating, setCreating] = useState(false);
  const [names, setNames] = useState<string[]>([]);
  const [error, setError] = useState("");
  const inputId = useId();
  const button = useRef<HTMLButtonElement>(null);

  function close() {
    setError("");
    setCreating(false);
    button.current?.focus();
  }

  return (
    <div className="@container/header rounded-3xl bg-[var(--workspace-brand-background)]">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-8 @[40rem]/header:px-6 @[64rem]/header:px-8">
        <div className="flex flex-col gap-4 @[32rem]/header:flex-row @[32rem]/header:flex-wrap @[32rem]/header:items-center @[32rem]/header:justify-between">
          <h4 className="text-3xl font-semibold leading-9 tracking-tight [overflow-wrap:anywhere]">
            Мои компании
          </h4>
          <Button
            ref={button}
            variant={creating ? "secondary" : "primary"}
            aria-expanded={creating}
            onClick={() => (creating ? close() : setCreating(true))}
          >
            <Icon name={creating ? "x" : "plus"} />
            {creating ? "Отменить" : "Создать компанию"}
          </Button>
        </div>
        {creating ? (
          <form
            className={`${kit.card} grid gap-4`}
            onKeyDown={(event) => {
              if (event.key === "Escape") close();
            }}
            onSubmit={(event) => {
              event.preventDefault();
              const field = event.currentTarget.elements.namedItem(
                "company",
              ) as HTMLInputElement;
              const name = field.value.trim();
              if (!name || names.includes(name)) {
                setError(
                  name
                    ? "Такое название уже есть в списке."
                    : "Введите название компании.",
                );
                field.focus();
                return;
              }
              setNames([name, ...names]);
              close();
            }}
          >
            <div className="grid min-w-0 gap-2">
              <label className={kit.label} htmlFor={inputId}>
                Название компании
              </label>
              <input
                autoFocus
                id={inputId}
                className={kit.field}
                name="company"
                aria-required="true"
                aria-invalid={Boolean(error)}
                aria-describedby={error ? inputId + "-error" : undefined}
                onChange={() => setError("")}
              />
              {error && (
                <p
                  id={inputId + "-error"}
                  role="alert"
                  className="text-sm text-[var(--workspace-brand-danger)]"
                >
                  {error}
                </p>
              )}
            </div>
            <Button type="submit" className="justify-self-start">
              Создать компанию
            </Button>
          </form>
        ) : names.length ? (
          <Surface>
            <ul
              aria-label="Мои компании"
              aria-live="polite"
              className="divide-y divide-[var(--workspace-brand-line)]"
            >
              {names.map((name) => (
                <li
                  key={name}
                  className="flex items-center gap-3 p-5 text-sm font-medium [overflow-wrap:anywhere]"
                >
                  <Icon name="cube" size={16} className={kit.muted} />
                  {name}
                </li>
              ))}
            </ul>
          </Surface>
        ) : (
          <Surface className="grid justify-items-center gap-2 p-5 text-center">
            <Icon name="cube" size={24} className={kit.muted} />
            <p className="font-semibold">Здесь появятся ваши компании</p>
            <p className={`text-sm leading-[22px] ${kit.muted}`}>
              Добавьте первую компанию кнопкой в шапке. Данные останутся в
              примере.
            </p>
          </Surface>
        )}
      </div>
    </div>
  );
}
