"use client";

import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import { twMerge } from "tailwind-merge";
import { useEffect, useId, useRef, useState } from "react";
import { Component as SharedIcon } from "../../../../shared/icon";
import { accounts, demoBank, offers, providers } from "./fixture";
import type { IComponentPropsExtended } from "./interface";

const panel = "min-w-0 rounded-2xl border border-border bg-card p-5";
const field =
  "min-h-12 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-sm font-normal focus-visible:outline-2 focus-visible:outline-offset-2";
const primary = twMerge(settingsFormStyles.primary, "w-full px-4");
const secondary = twMerge(settingsFormStyles.secondary, "px-4");
const label = "grid min-w-0 gap-2 text-sm font-medium";

function amountLabel(value: string, symbol: string, en: boolean) {
  const match = /^(\d+)(?:[,.](\d{0,2}))?$/.exec(value.trim());
  if (!match || !/[1-9]/.test(value)) return null;
  const whole = BigInt(match[1]).toLocaleString(en ? "en-US" : "ru-RU");
  const fraction = match[2] || "";
  return whole + (fraction ? (en ? "." : ",") + fraction : "") + " " + symbol;
}

function Checkout({
  language,
  eligible,
  total,
  methods,
  currency,
}: {
  language: "en" | "ru";
  eligible: typeof accounts;
  total: string | null;
  methods: typeof providers;
  currency: string;
}) {
  const en = language === "en";
  const [id, setId] = useState("");
  const [provider, setProvider] = useState(methods[0]?.name);
  const [review, setReview] = useState(false);
  const [email, setEmail] = useState("alex@example.com");
  const [comment, setComment] = useState("");
  const account = eligible.find((item) => item.id === id);
  const ready = Boolean(total && account && provider && email.trim());
  const receiver = en ? "Receiving account" : "Счёт для зачисления";
  return (
    <form
      className="grid min-w-0 gap-4 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready && !review) setReview(true);
      }}
    >
      <p className="flex flex-wrap justify-between gap-2 rounded-xl bg-muted p-4">
        {en ? "Total" : "Итого"}
        <strong className="ms-auto text-end font-semibold tabular-nums">
          {total ?? "—"}
        </strong>
      </p>
      <fieldset disabled={review} className="grid min-w-0 gap-4">
        <div className="space-y-2">
          <label className={label}>
            {receiver}
            <select
              className={field}
              aria-label={receiver}
              disabled={!eligible.length}
              value={account?.id ?? ""}
              onChange={(event) => setId(event.target.value)}
              required
            >
              <option value="">
                {en ? "Choose an account" : "Выберите счёт"}
              </option>
              {eligible.map((item) => (
                <option key={item.id} value={item.id}>
                  {item[language]} ·· {item.id}
                </option>
              ))}
            </select>
          </label>
          {eligible.length ? (
            <p className="text-muted-foreground">
              {en
                ? currency + " will be credited after payment confirmation."
                : "Зачислим " + currency + " после подтверждения платежа."}
            </p>
          ) : (
            <p role="alert" className="text-destructive">
              {en
                ? "Connect a personal account to this bank first."
                : "Подключите личный счёт к выбранному банку."}
            </p>
          )}
        </div>
        <label className={label}>
          {en ? "Payment method" : "Способ оплаты"}
          <select
            className={field}
            value={provider ?? ""}
            disabled={!methods.length}
            onChange={(event) => setProvider(event.currentTarget.value)}
          >
            {methods.length ? (
              methods.map((item) => (
                <option key={item.name} value={item.name}>
                  {item.name}
                </option>
              ))
            ) : (
              <option value="">{en ? "Not available" : "Недоступно"}</option>
            )}
          </select>
        </label>
        <label className={label}>
          {en ? "Email for a bill" : "Email для счёта"}
          <input
            className={field}
            type="email"
            autoComplete="off"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>
        <label className={label}>
          {en ? "Comment" : "Комментарий"}
          <input
            className={field}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
          />
        </label>
      </fieldset>
      {review ? (
        <div className="grid gap-4">
          <p role="status" className="rounded-xl bg-muted p-4">
            {en
              ? "The next step would open " +
                provider +
                ". This preview does not send a payment."
              : "Далее откроется страница оплаты " +
                provider +
                ". В этом примере платёж не отправляется."}
          </p>
          <button
            autoFocus
            type="button"
            className={secondary}
            onClick={() => setReview(false)}
          >
            {en ? "Edit details" : "Изменить данные"}
          </button>
        </div>
      ) : (
        <button type="submit" disabled={!ready} className={primary}>
          {en ? "Proceed to payment" : "Перейти к оплате"}
        </button>
      )}
    </form>
  );
}

export function Component({
  walletHref,
  linkTarget,
  cart,
  language = "ru",
  multipleOffers,
  empty,
  longValues,
  unavailable,
}: IComponentPropsExtended) {
  const en = language === "en";
  const id = useId();
  const [value, setValue] = useState(longValues ? "123456789012.34" : "0.01");
  const [store, setStore] = useState(multipleOffers ? offers[0] : demoBank);
  const [currency, setCurrency] = useState(store.currencies[0]);
  const [outlet, setOutlet] = useState(store.outlets[0].id);
  const plans = useRef<HTMLElement>(null);
  useEffect(() => {
    if (window.location.hash === "#wallet-plans")
      plans.current?.scrollIntoView({ block: "start" });
  }, []);
  const [localCart, setLocalCart] = useState({
    open: false,
    containsDeposit: false,
  });
  const { open: cartOpen, containsDeposit: inCart } = cart ?? localCart;
  const setCart = cart?.onChange ?? setLocalCart;
  const [oneStep, setOneStep] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  const symbol = currency === "RUB" ? "₽" : "$";
  const total = amountLabel(value, symbol, en);
  const eligible = unavailable
    ? []
    : accounts.filter(
        (a) => a.bank === store.id && a.currencies.includes(currency),
      );
  const methods = providers.filter(
    (p) => p.currency === currency && store.providers.includes(p.name),
  );
  const product = !multipleOffers
    ? en
      ? "Ruble wallet deposit"
      : "Пополнение рублёвого кошелька"
    : en
      ? "Account deposit"
      : "Пополнение счёта";
  const checkout = (
    <Checkout
      key={JSON.stringify([value, currency, store.id, outlet])}
      language={language}
      eligible={eligible}
      total={total}
      currency={currency}
      methods={methods}
    />
  );
  const wallets = (
    <a
      href={walletHref}
      data-site-path="/rbac/subjects/billing-module/wallets"
      target={linkTarget}
      className={settingsFormStyles.plain}
    >
      <SharedIcon
        variant="phosphor"
        name="wallet"
        className="text-muted-foreground"
      />
      {en ? "Accounts and currency exchange" : "Счета и обмен валют"}
      <SharedIcon variant="phosphor" name="arrow-up-right" size={20} />
    </a>
  );
  useEffect(() => {
    if (cartOpen) dialog.current?.showModal();
    else dialog.current?.close();
  }, [cartOpen]);
  function close() {
    setCart({ open: false, containsDeposit: inCart });
  }
  const currencySelect = (
    <label className={label + " relative"}>
      {en ? "Currency" : "Валюта"}
      <select
        className={field + " appearance-none pe-10 shadow-sm"}
        value={currency}
        onChange={(event) => setCurrency(event.target.value)}
      >
        {store.currencies.map((c) => (
          <option key={c}>{c}</option>
        ))}
      </select>
      <SharedIcon
        variant="phosphor"
        name="caret-down"
        className="pointer-events-none absolute end-4 bottom-4 size-4 text-muted-foreground"
      />
    </label>
  );
  return (
    <section
      id="wallet-plans"
      ref={plans}
      data-module="ecommerce"
      data-model="widget"
      data-variant="deposit-find"
      data-ds-block="ecommerce.widget.deposit-find"
      lang={language}
      className="@container/deposit min-w-0 scroll-mt-24 text-foreground [overflow-wrap:anywhere]"
    >
      {empty ? (
        <div className={panel}>
          <p role="status">
            {en
              ? "There are no deposit offers right now. Check your accounts or try again later."
              : "Сейчас нет предложений пополнения. Проверьте свои счета или вернитесь позже."}
          </p>
          {wallets}
        </div>
      ) : (
        <>
          {multipleOffers && (
            <fieldset disabled={inCart} className="mb-6 min-w-0">
              <legend className="mb-3 text-sm font-medium">
                {en ? "Choose a deposit offer" : "Выберите предложение"}
              </legend>
              <div className="grid min-w-0 gap-3 @[22rem]/deposit:grid-cols-2 @4xl/deposit:grid-cols-3">
                {offers.map((offer) => (
                  <label
                    key={offer.id}
                    className="flex min-h-12 min-w-0 cursor-pointer items-center gap-3 rounded-xl border border-input bg-card p-4 text-sm font-medium hover:bg-muted has-checked:border-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-disabled:cursor-default"
                  >
                    <input
                      type="radio"
                      name={id + "-pack"}
                      className="size-5 shrink-0 appearance-none rounded-full border border-muted-foreground bg-card checked:border-4 checked:border-primary checked:bg-foreground focus-visible:outline-none"
                      value={offer.id}
                      checked={store.id === offer.id}
                      onChange={() => {
                        setStore(offer);
                        setOutlet(offer.outlets[0].id);
                        if (!offer.currencies.includes(currency))
                          setCurrency(offer.currencies[0]);
                      }}
                    />
                    <span>{offer[language]}</span>
                    <span
                      aria-hidden
                      className="ms-auto text-xs font-normal text-muted-foreground"
                    >
                      {offer.currencies.join(" · ")}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <form
            className="grid min-w-0 items-start gap-6 @4xl/deposit:grid-cols-12"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (!total || !eligible.length || !methods.length) return;
              setOneStep(false);
              setCart({ open: true, containsDeposit: true });
            }}
          >
            <div className={panel + " space-y-4 @4xl/deposit:col-span-7"}>
              <h2 className="text-xl font-semibold tracking-tight">
                {en ? "Deposit details" : "Параметры пополнения"}
              </h2>
              <fieldset
                className="grid min-w-0 gap-4 @[30rem]/deposit:grid-cols-2"
                disabled={inCart}
              >
                <label className={label}>
                  {en ? "Deposit amount, " + currency : "Сумма, " + symbol}
                  <input
                    className={field + " tabular-nums"}
                    inputMode="decimal"
                    maxLength={16}
                    value={value}
                    onChange={(event) => setValue(event.target.value)}
                    aria-invalid={!total}
                    aria-describedby={!total ? id + "-amount" : undefined}
                  />
                </label>
                {currencySelect}
                <label
                  className={label + " relative @[30rem]/deposit:col-span-2"}
                >
                  {en ? "Store" : "Магазин"}
                  <select
                    className={field + " appearance-none pe-10 shadow-sm"}
                    value={outlet}
                    onChange={(event) => setOutlet(event.target.value)}
                  >
                    {store.outlets.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o[language]}
                      </option>
                    ))}
                  </select>
                  <SharedIcon
                    variant="phosphor"
                    name="caret-down"
                    className="pointer-events-none absolute end-4 bottom-4 size-4 text-muted-foreground"
                  />
                </label>
              </fieldset>
              {!total && (
                <p
                  id={id + "-amount"}
                  role="alert"
                  className="text-sm text-destructive"
                >
                  {en
                    ? "Enter a positive amount with up to two decimal places."
                    : "Введите сумму больше нуля. После запятой можно указать до двух цифр."}
                </p>
              )}
              {!eligible.length && (
                <p role="alert" className="text-sm text-destructive">
                  {en
                    ? "Open a personal account with this bank to add funds."
                    : "Для пополнения откройте личный счёт в выбранном банке."}
                </p>
              )}
            </div>
            <aside className={panel + " space-y-4 @4xl/deposit:col-span-5"}>
              <h2 className="text-xl font-semibold tracking-tight">
                {en ? "Summary" : "Расчёт"}
              </h2>
              <dl className="grid gap-4 text-sm" aria-live="polite">
                <div className="flex flex-wrap justify-between gap-2">
                  <dt>{product}</dt>
                  <dd className="ms-auto text-end font-medium tabular-nums">
                    {total ?? "—"}
                  </dd>
                </div>
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-border pt-4">
                  <dt className="font-medium">{en ? "Total" : "Итого"}</dt>
                  <dd className="ms-auto text-end text-2xl font-semibold leading-8 tracking-tight tabular-nums">
                    {total ?? "—"}
                  </dd>
                </div>
              </dl>
              <button
                type="submit"
                className={primary}
                disabled={!total || !eligible.length || !methods.length}
              >
                {inCart
                  ? en
                    ? "Open cart"
                    : "Открыть корзину"
                  : en
                    ? "Add to cart"
                    : "Добавить в корзину"}
              </button>
            </aside>
          </form>
          {!inCart && (
            <details
              className="mt-4 rounded-xl border border-border bg-card"
              open={oneStep}
              onToggle={(event) => setOneStep(event.currentTarget.open)}
            >
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold hover:bg-muted active:bg-border focus-visible:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                <SharedIcon
                  variant="phosphor"
                  name="credit-card"
                  className="size-4 text-muted-foreground"
                />
                {en ? "One step checkout" : "Купить в один шаг"}
                <SharedIcon
                  variant="phosphor"
                  name="arrow-right"
                  className="size-4 text-muted-foreground"
                />
              </summary>
              {oneStep && (
                <div className="border-t border-border p-5">{checkout}</div>
              )}
            </details>
          )}
          <details className="mt-6 text-sm">
            <summary className="min-h-11 w-fit cursor-pointer rounded-xl py-3 font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2">
              {en ? "Bank offer details" : "О предложении банка"}
            </summary>
            <p className="font-medium">
              {store[language]} ·{" "}
              {methods.map((method) => method.name).join(" / ")}
            </p>
            <p className="leading-6 text-muted-foreground">
              {en
                ? "No fee. Funds go to your personal account after payment confirmation."
                : "Без комиссии. Деньги поступят на личный счёт после подтверждения оплаты."}
            </p>
          </details>
          <div className="mt-6">{wallets}</div>
        </>
      )}
      {(cartOpen || inCart) && (
        <dialog
          ref={dialog}
          onCancel={close}
          aria-labelledby={id + "-cart"}
          className="fixed inset-0 m-auto max-h-[90dvh] w-full max-w-lg rounded-2xl border border-border bg-card p-5 text-foreground backdrop:bg-foreground/30"
        >
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2
              id={id + "-cart"}
              className="text-xl font-semibold tracking-tight"
            >
              {en ? "Cart" : "Корзина"}
            </h2>
            <button
              type="button"
              className={twMerge(secondary, "size-11 p-0")}
              aria-label={en ? "Close" : "Закрыть"}
              onClick={close}
            >
              <SharedIcon variant="phosphor" name="x" size={20} />
            </button>
          </div>
          {inCart ? (
            <>
              <div className="mb-4 grid gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm">
                    <strong>{product}</strong>
                    <p className="text-muted-foreground">
                      {store[language]} ·{" "}
                      {
                        store.outlets.find((item) => item.id === outlet)?.[
                          language
                        ]
                      }
                    </p>
                  </div>
                  <button
                    type="button"
                    className={twMerge(settingsFormStyles.danger, "px-4")}
                    onClick={() => {
                      dialog.current?.close();
                      setCart({ open: false, containsDeposit: false });
                    }}
                  >
                    {en ? "Remove" : "Удалить"}
                  </button>
                </div>
                {currencySelect}
              </div>
              {checkout}
            </>
          ) : (
            <p role="status" className="text-sm text-muted-foreground">
              {en ? "Your cart is empty." : "В корзине пока нет товаров."}
            </p>
          )}
        </dialog>
      )}
    </section>
  );
}
