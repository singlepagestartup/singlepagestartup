import type { IComponentProps } from "./interface";
import { Component as SharedIcon } from "../../../../shared/icon";
const panel = "rounded-[24px] border border-[#e1e6dd] bg-white p-5 sm:p-6";
export function Component(props: IComponentProps) {
  return (
    <section
      data-ds-block="website-builder.widget.content-wallet-accounts"
      data-module="website-builder"
      data-model="widget"
      data-variant={props.variant ?? "content-wallet-accounts"}
      lang="ru"
      className="min-h-screen bg-[#f5f7f2] font-default text-[#192a21] antialiased"
    >
      <header className="border-b border-[#dce2d8] bg-white">
        <div className="mx-auto flex min-h-16 max-w-[1216px] items-center justify-between gap-3 px-4 sm:px-8">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-[#d1fa6e]">
              <SharedIcon variant="phosphor" name="wallet" size={20} />
            </span>
            <span className="text-sm font-bold sm:text-base">
              Личный кабинет
            </span>
            <span className="ml-3 hidden border-l border-[#dce2d8] pl-5 text-sm text-[#53645a] sm:inline">
              Финансы
            </span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="hidden sm:inline">
              {props.userName ?? "Анна К."}
            </span>
            <span className="grid size-9 place-items-center rounded-full bg-[#e8eddf] text-xs font-bold">
              {props.userName?.[0] ?? "А"}К
            </span>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-[1216px] space-y-5 px-4 py-6 sm:px-8 sm:py-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-[34px] leading-none font-semibold tracking-[-0.055em] sm:text-[44px]">
            Счета и валюты
          </h1>
          {props.selector}
        </div>
        {props.notice || (
          <>
            <div className="grid items-stretch gap-4 lg:grid-cols-[1.65fr_1fr]">
              <section
                aria-label="Остаток счёта"
                className="relative isolate flex min-h-[240px] flex-col overflow-hidden rounded-[26px] bg-[#d6f694] p-5 sm:min-h-[268px] sm:p-7"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-36 -top-32 -z-10 size-80 rounded-full border-[34px] border-[#b8df71] sm:-right-24 sm:-top-40 sm:size-96 sm:border-[44px]"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-20 -top-20 -z-10 size-48 rounded-full border-[22px] border-[#c6e983] sm:-right-8 sm:-top-24 sm:size-64 sm:border-[32px]"
                />
                {props.balance}
              </section>
              <section className={panel} aria-label="Валюты счёта">
                <h2 className="mb-2 text-xl font-semibold tracking-tight">
                  Валюты счёта
                </h2>
                {props.currencies}
              </section>
            </div>
            {props.operation && (
              <section
                aria-label="Детали операции"
                aria-live="polite"
                className={panel}
              >
                {props.operation}
              </section>
            )}
            <div className="grid items-stretch gap-4 lg:grid-cols-[1.65fr_1fr]">
              <section className={panel} aria-label="Последние операции">
                <h2 className="mb-1 text-xl font-semibold tracking-tight">
                  Последние операции
                </h2>
                {props.activity}
              </section>
              <section className={panel} aria-label="Курсы банка">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-semibold tracking-tight">
                    Курсы банка
                  </h2>
                  <SharedIcon variant="phosphor" name="trend-up" size={20} />
                </div>
                {props.offers}
              </section>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
