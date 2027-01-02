import type { IComponentProps } from "./interface";

const panel = "min-w-0 rounded-2xl border border-border bg-card p-5";
const heading = "mb-4 text-xl font-semibold tracking-tight";
export function Component({
  language = "ru",
  title,
  action,
  tabs,
  walletHeader,
  userName,
  notice,
  selector,
  children,
  balance,
  currencies,
  activity,
  offers,
  operation,
}: IComponentProps) {
  const en = language === "en";
  const currenciesLabel = en ? "Account currencies" : "Валюты счёта";
  const historyLabel = en ? "Recent transactions" : "Последние операции";
  const bankLabel = en ? "Bank rates" : "Курсы банка";
  return (
    <section
      data-ds-block="website-builder.widget.content-wallet-accounts"
      data-module="website-builder"
      data-model="widget"
      data-variant="content-wallet-accounts"
      lang={language}
      className="mx-auto w-full min-w-0 max-w-7xl space-y-6 px-4 py-8 text-foreground [overflow-wrap:anywhere] sm:px-6 lg:px-8"
    >
      <header
        className={
          tabs
            ? "min-w-0 rounded-2xl border border-border bg-card sticky top-20 z-10 [@media(max-height:640px)]:static"
            : undefined
        }
      >
        {walletHeader ?? (
          <div className="flex min-h-11 min-w-0 flex-wrap items-center justify-between gap-3">
            <div className="grid min-w-0 justify-items-start gap-1">
              <h1 className="text-3xl leading-9 font-semibold tracking-tight">
                {title ?? (en ? "Money" : "Деньги")}
              </h1>
              {userName && (
                <p className="mt-2 text-sm text-muted-foreground">{userName}</p>
              )}
            </div>
            {action}
          </div>
        )}
        {tabs}
      </header>
      {notice || children || (
        <>
          {selector}
          {operation && (
            <section
              aria-label={en ? "Transaction details" : "Детали операции"}
              className={panel}
            >
              {operation}
            </section>
          )}
          <div className="grid min-w-0 gap-6 lg:grid-cols-12">
            <section
              aria-label={en ? "Account balance" : "Остаток счёта"}
              className={panel + " flex flex-col lg:col-span-7"}
            >
              {balance}
            </section>
            <section
              aria-label={currenciesLabel}
              className={panel + " lg:col-span-5"}
            >
              <h2 className={heading}>{currenciesLabel}</h2>
              {currencies}
            </section>
            <section
              aria-label={historyLabel}
              className={panel + " lg:col-span-7"}
            >
              <h2 className={heading}>{historyLabel}</h2>
              {activity}
            </section>
            <section
              aria-label={bankLabel}
              className={panel + " lg:col-span-5"}
            >
              <h2 className={heading}>{bankLabel}</h2>
              {offers}
            </section>
          </div>
        </>
      )}
    </section>
  );
}
