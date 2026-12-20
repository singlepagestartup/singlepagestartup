import { cn } from "@sps/shared-frontend-client-utils";
import type { IComponentPropsExtended } from "./interface";

const panel =
  "min-w-0 rounded-[24px] border border-[#e1e6dd] bg-white p-5 sm:p-6";
const row = "grid items-stretch gap-4 lg:grid-cols-[1.65fr_1fr]";

export function Component({
  data,
  language,
  slots,
  children,
  className,
  variant,
}: IComponentPropsExtended) {
  const account = slots?.walletAccounts;
  const ru = language === "ru";
  return (
    <section
      data-module="website-builder"
      data-model="widget"
      data-id={data.id}
      data-variant={variant}
      className={cn(
        "min-h-screen w-full bg-[#f5f7f2] font-default text-[#192a21]",
        data.className,
        className,
      )}
    >
      <div className="mx-auto max-w-[1216px] space-y-5 px-4 py-6 sm:px-8 sm:py-8">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-[34px] font-semibold leading-none tracking-[-0.055em] sm:text-[44px]">
            {data.title?.[language] ||
              data.title?.en ||
              (ru ? "Счета и валюты" : "Accounts and currencies")}
          </h1>
          {account?.selector}
        </header>
        {account && (
          <>
            <div className={row}>
              <section
                aria-label={ru ? "Остаток счёта" : "Account balance"}
                className="relative isolate flex min-h-[240px] min-w-0 flex-col overflow-hidden rounded-[26px] bg-[#d6f694] p-5 sm:min-h-[268px] sm:p-7"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-36 -top-32 -z-10 size-80 rounded-full border-[34px] border-[#b8df71] sm:-right-24 sm:-top-40 sm:size-96 sm:border-[44px]"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-20 -top-20 -z-10 size-48 rounded-full border-[22px] border-[#c6e983] sm:-right-8 sm:-top-24 sm:size-64 sm:border-[32px]"
                />
                {account.balance}
              </section>
              <section className={panel}>
                <h2 className="mb-2 text-xl font-semibold">
                  {ru ? "Валюты счёта" : "Account currencies"}
                </h2>
                {account.currencies}
              </section>
            </div>
            {account.operation && (
              <section aria-live="polite" className={panel}>
                {account.operation}
              </section>
            )}
            <div className={row}>
              <section className={panel}>
                <h2 className="mb-1 text-xl font-semibold">
                  {ru ? "Последние операции" : "Recent activity"}
                </h2>
                {account.history}
              </section>
              <section className={panel}>
                <h2 className="mb-1 text-xl font-semibold">
                  {ru ? "Курсы банка" : "Bank rates"}
                </h2>
                {account.offers}
              </section>
            </div>
          </>
        )}
        {children}
      </div>
    </section>
  );
}
