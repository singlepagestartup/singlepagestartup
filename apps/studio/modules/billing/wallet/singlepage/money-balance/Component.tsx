import { variant, type IComponentProps } from "./interface";
import { ArrowDownToLine } from "lucide-react";
import { Component as Currency } from "../../../currency";
import { formatted } from "../../fixtures";
import { styles } from "../../shared/styles";
export function Component({
  wallet,
  active,
  store,
  bank,
  language,
  onTransfer,
  onSettings,
  onCurrency,
  noExchange,
  depositHref,
  linkTarget,
}: IComponentProps) {
  const en = language === "en";
  const amount = (value: bigint) => formatted(value, en);
  return (
    <section
      data-module="billing"
      data-model="wallet"
      data-variant={variant}
      data-ds-block="billing.wallet.money-balance"
      data-id={wallet.id}
      className={styles.panel + " @container"}
      aria-label={
        store
          ? en
            ? "Account balance"
            : "Остаток счёта"
          : en
            ? "Currencies"
            : "Валюты"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        {store && active ? (
          <div className="min-w-0">
            <p className="mb-2 break-words text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">
              {amount(active.available)} {active.code}
            </p>
            <p className="text-sm text-muted-foreground tabular-nums">
              {en ? "Balance" : "На счёте"}{" "}
              {amount(active.available + active.reserved)} {active.code} ·{" "}
              {en ? "Held" : "В резерве"} {amount(active.reserved)}{" "}
              {active.code}
            </p>
          </div>
        ) : (
          <h2 className="text-xl font-semibold tracking-tight">
            {en ? "Currencies" : "Валюты"}
          </h2>
        )}
        {bank ? (
          <div className="flex flex-wrap items-center gap-2">
            {!store && (
              <a
                href={depositHref}
                target={linkTarget}
                className={styles.secondary}
              >
                <ArrowDownToLine aria-hidden className="size-5" />
                {en ? "Top up" : "Пополнить"}
              </a>
            )}
            <button
              type="button"
              className={styles.primary}
              onClick={(event) => onTransfer(event.currentTarget)}
            >
              {en ? "Transfer" : "Перевести"}
            </button>
          </div>
        ) : (
          <button
            type="button"
            className={styles.secondary}
            onClick={() => onSettings()}
          >
            {en ? "Connect a bank" : "Подключить банк"}
          </button>
        )}
      </div>
      {!store && bank && noExchange && (
        <p className="mt-4 text-sm text-muted-foreground">{noExchange}</p>
      )}

      {(!store || wallet.balances.length > 1) && (
        <div className="mt-5 grid gap-2 border-t border-border pt-4 @[36rem]:grid-cols-2 @[53rem]:grid-cols-3">
          {wallet.balances.map((balance) => (
            <Currency
              key={balance.code}
              variant="money-balance"
              language={language}
              balance={balance}
              selected={balance.code === active?.code}
              onChange={onCurrency}
            />
          ))}
        </div>
      )}
    </section>
  );
}
