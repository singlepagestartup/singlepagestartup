"use client";

import { settingsFormStyles as styles } from "@sps/shared-ui-shadcn/form/styles";
import { twMerge } from "tailwind-merge";
import { useEffect, useId, useRef, useState } from "react";

import { Component as SharedIcon } from "../../../../../../shared/icon";
import { Component as EcommerceModuleStore } from "../../../../../../ecommerce/store";
import { Component as EcommerceModuleOrder } from "../../../../../../ecommerce/order";
import { Component as BillingModuleWallet } from "../../../../../../billing/wallet";
import { Component as ProductCheckout } from "../../../me/ecommerce-module/product/checkout-default";
import { studioAccount } from "../../../me/account/fixture";
import { depositAccounts, offers, providers } from "./fixture";
import { variant, type IComponentPropsExtended } from "./interface";

function parseAmount(value: string) {
  const match = /^(\d+)(?:[,.](\d{0,2}))?$/.exec(value.trim());
  if (!match || match[1].length > 16) return null;
  const amount =
    BigInt(match[1]) * 100n + BigInt((match[2] ?? "").padEnd(2, "0"));
  return amount > 0n ? amount : null;
}

export function Component({
  walletHref,
  linkTarget,
  cart,
  language = "en",
  empty,
  longValues,
  unavailable,
  allowedProviders,
}: IComponentPropsExtended) {
  const en = language === "en";
  const id = useId();
  const [localCart, setCart] = useState({
    open: false,
    containsDeposit: false,
  });
  const currentCart = cart ?? { ...localCart, onChange: setCart };
  const [offerId, setOfferId] = useState(offers[0].id);
  const offer = offers.find((item) => item.id === offerId)!;
  const currencies = offer.currencies;
  const [currency, setCurrency] = useState(currencies[0]);
  const [accountId, setAccountId] = useState("");
  const [value, setValue] = useState(longValues ? "123456789012.34" : "1000");
  const plans = useRef<HTMLElement>(null);
  useEffect(() => {
    if (window.location.hash === "#wallet-plans")
      plans.current?.scrollIntoView({ block: "start" });
  }, []);
  function changeCurrency(code: string) {
    setCurrency(code);
    setValue("");
    setAccountId("");
  }

  const symbol = currency === "RUB" ? "₽" : "$";
  const presets =
    currency === "RUB" ? [500, 1000, 2000, 5000] : [10, 25, 50, 100];
  const money = (minor: bigint, decimals = false) => {
    const whole = (minor / 100n).toLocaleString(en ? "en-US" : "ru-RU");
    const fraction = minor % 100n;
    return (
      whole +
      (decimals || fraction
        ? (en ? "." : ",") + String(fraction).padStart(2, "0")
        : "") +
      " " +
      symbol
    );
  };
  const amount = parseAmount(value);
  const invalid = amount === null && value !== "";

  const eligible = unavailable
    ? []
    : depositAccounts(en, longValues).flatMap((link) => {
        const balance = link.currencies.find((item) => item.code === currency);
        return link.servicing.storeId === offer.storeId && balance
          ? [{ ...link, balance }]
          : [];
      });
  const account =
    eligible.find((item) => item.wallet.id === accountId) ?? eligible[0];
  const balance = account?.balance.available;
  const methods = providers[currency].filter(
    (method) => !allowedProviders || allowedProviders.includes(method),
  );
  const accountName = account
    ? account.wallet.title + " ·· " + account.wallet.id
    : "—";
  const total = amount === null ? "—" : money(amount);
  const receiver = en ? "Receiving account" : "Счёт для зачисления";
  const wallets = (
    <a
      href={walletHref}
      data-site-path="/rbac/subjects/money"
      target={linkTarget}
      className={twMerge(
        styles.plain,
        "min-h-11 text-xs @[26rem]/inputs:text-sm",
      )}
    >
      {en ? (
        <>
          <span className="@[18rem]/inputs:hidden">Accounts</span>
          <span className="hidden @[18rem]/inputs:inline">Manage accounts</span>
        </>
      ) : (
        "Мои счета"
      )}
      <SharedIcon variant="phosphor" name="arrow-up-right" />
    </a>
  );

  return (
    <section
      id="wallet-plans"
      ref={plans}

      data-module="rbac"
      data-model="subject"
      data-id={studioAccount.subject.id}
      data-variant={variant}
      lang={language}
      className="@container/deposit min-w-0 scroll-mt-24 text-foreground [overflow-wrap:anywhere]"
    >
      {empty ? (
        <div className={styles.panel}>
          <p role="status">
            {en
              ? "There are no deposit offers right now. Check your accounts or try again later."
              : "Сейчас нет предложений пополнения. Проверьте свои счета или вернитесь позже."}
          </p>
          {wallets}
        </div>
      ) : (
        <div className="grid min-w-0 gap-3 @4xl/deposit:grid-cols-[minmax(0,1.4fr)_minmax(21rem,1fr)] @4xl/deposit:gap-6">
          <fieldset
            disabled={currentCart.containsDeposit}
            className="@container/inputs flex min-w-0 flex-col gap-4 rounded-3xl border border-border bg-card p-4 @4xl/deposit:gap-5 @4xl/deposit:p-7 @5xl/deposit:p-8"
          >
            <fieldset className="min-w-0">
              <legend className="mb-2 text-base font-semibold @[26rem]/inputs:text-lg">
                {en ? "Bank" : "Банк"}
              </legend>
              <div className="grid grid-cols-2 gap-2 @[26rem]/inputs:gap-3">
                {offers.map((link) => (
                  <div
                    key={link.id}
                    data-module="ecommerce"
                    data-relation="stores-to-products"
                    data-id={link.id}
                    data-variant="default"
                  >
                    <EcommerceModuleStore
                      variant="deposit-option"
                      store={{ id: link.store.id, title: link.store[language] }}
                      name={id + "-bank"}
                      checked={offer.id === link.id}
                      onSelect={() => {
                        setOfferId(link.id);
                        setAccountId("");
                        if (!link.currencies.includes(currency))
                          changeCurrency(link.currencies[0]);
                      }}
                    />
                  </div>
                ))}
              </div>
            </fieldset>
            <div className="min-w-0">
              <div className="-mt-2 mb-1 flex @4xl/deposit:mb-2 flex-wrap items-center justify-between gap-x-2">
                <h2
                  id={id + "-receiver"}
                  className="text-base font-semibold @[26rem]/inputs:text-lg"
                >
                  {receiver}
                </h2>
                {wallets}
              </div>
              {eligible.length ? (
                <div
                  role="radiogroup"
                  aria-labelledby={id + "-receiver"}
                  className={twMerge(
                    "grid min-w-0 grid-cols-2 gap-2 @[26rem]/inputs:gap-3",
                    longValues && "grid-cols-1 @[32rem]/inputs:grid-cols-2",
                  )}
                >
                  {eligible.map((link) => (
                    <div
                      key={link.ownershipId}
                      data-module="rbac"
                      data-relation="subjects-to-billing-module-wallets"
                      data-variant="default"
                      data-id={link.ownershipId}
                      className={twMerge(
                        "grid",
                        eligible.length === 1 && "col-span-full",
                      )}
                    >
                      <div
                        data-module="ecommerce"
                        data-relation="stores-to-billing-module-wallets"
                        data-variant="default"
                        className="grid"
                        data-id={link.servicing.id}
                      >
                        <div
                          data-module="billing"
                          data-relation="wallets-to-currencies"
                          data-variant="default"
                          data-id={link.balance.id}
                        >
                          <BillingModuleWallet
                            variant="deposit-option"
                            wallet={link.wallet}
                            balance={money(link.balance.available, true)}
                            name={id + "-account"}
                            checked={account === link}
                            onSelect={setAccountId}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p role="alert" className="rounded-xl bg-muted p-4 text-sm">
                  {en
                    ? "Connect a personal account to this bank to add funds."
                    : "Для пополнения подключите личный счёт к выбранному банку."}
                </p>
              )}
            </div>
            <div className="min-w-0 space-y-2 @4xl/deposit:space-y-3">
              <label
                htmlFor={id + "-value"}
                className="block text-base font-semibold @[26rem]/inputs:text-lg"
              >
                {en ? "Top-up amount" : "Сумма пополнения"}
              </label>
              <div
                className={twMerge(
                  "flex min-w-0 items-center gap-3 rounded-2xl border border-input bg-background px-4 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring",
                  invalid && "border-destructive",
                )}
              >
                <input
                  form={id + "-checkout"}
                  name="amount"
                  id={id + "-value"}
                  onFocus={(event) => event.currentTarget.select()}
                  className={twMerge(
                    "min-h-14 w-full min-w-0 bg-transparent text-3xl font-semibold tracking-tight tabular-nums outline-none @4xl/deposit:min-h-20 @[26rem]/inputs:text-4xl",
                    value.length > 8 && "text-base @[26rem]/inputs:text-xl",
                  )}
                  aria-label={
                    en
                      ? "Top-up amount, " + currency
                      : "Сумма пополнения, " + symbol
                  }
                  inputMode="decimal"
                  placeholder="0"
                  autoComplete="off"
                  value={value}
                  onChange={(event) => setValue(event.target.value)}
                  aria-invalid={invalid}
                  aria-describedby={invalid ? id + "-amount" : undefined}
                />

                {currencies.length > 1 ? (
                  <div
                    role="group"
                    aria-label={en ? "Currency" : "Валюта"}
                    className="flex shrink-0 items-center rounded-xl bg-muted p-1"
                  >
                    {currencies.map((code) => (
                      <button
                        type="button"
                        key={code}
                        aria-pressed={currency === code}
                        onClick={() => changeCurrency(code)}
                        className="min-h-10 rounded-lg px-2 text-xs font-semibold text-muted-foreground hover:text-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-sm @[26rem]/inputs:px-3 @[26rem]/inputs:text-sm"
                      >
                        {code}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span
                    aria-hidden
                    className="shrink-0 rounded-lg bg-muted px-3 py-2 text-sm font-semibold"
                  >
                    {symbol} {currency}
                  </span>
                )}
              </div>
              {invalid && (
                <p
                  id={id + "-amount"}
                  role="alert"
                  className="text-sm text-destructive"
                >
                  {en
                    ? "Enter a positive amount with up to 16 digits and two decimal places."
                    : "Введите сумму больше нуля. До запятой можно указать до 16 цифр, после неё до двух."}
                </p>
              )}
              <div className="grid grid-cols-2 gap-2 @[15rem]/inputs:grid-cols-4">
                {presets.map((preset) => {
                  const minor = BigInt(preset) * 100n;
                  return (
                    <button
                      key={preset}
                      type="button"
                      aria-pressed={amount === minor}
                      onClick={() => setValue(String(preset))}
                      className={twMerge(
                        styles.button,
                        "w-full whitespace-nowrap border-border bg-card px-1 text-xs tabular-nums hover:bg-muted aria-pressed:border-default aria-pressed:bg-default aria-pressed:text-default-foreground @[22rem]/inputs:text-sm",
                      )}
                    >
                      {money(minor)}
                    </button>
                  );
                })}
              </div>
            </div>

            <p className="mt-auto text-xs leading-5 text-muted-foreground @[26rem]/inputs:text-sm">
              {en
                ? "Funds arrive after the bank confirms payment."
                : "Зачисление после подтверждения банка."}
            </p>
          </fieldset>
          <EcommerceModuleOrder
            variant="deposit-summary"
            language={language}
            amountId={id + "-value"}
            accountName={accountName}
            total={total}
            fee={money(0n)}
            balanceAfter={
              balance !== undefined && amount !== null
                ? money(balance + amount, true)
                : "—"
            }
            checkoutSlot={
              <ProductCheckout
                variant="me-ecommerce-module-product-checkout-default"
                formId={id + "-checkout"}
                language={language}
                methods={methods}
                total={total}
                accountName={accountName}
                seller={offer.store[language]}
                ready={Boolean(amount && account)}
                cart={currentCart}
              />
            }
          />
        </div>
      )}
    </section>
  );
}
