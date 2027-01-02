"use client";

import { settingsFormStyles as styles } from "@sps/shared-ui-shadcn/form/styles";
import { twMerge } from "tailwind-merge";
import { useEffect, useId, useRef, useState } from "react";

import { Component as SharedIcon } from "../../../../../../../shared/icon";
import { studioAccount } from "../../../account/fixture";
import {
  variant,
  type IComponentPropsExtended,
  type Provider,
} from "./interface";

const labels: Record<Provider, string> = {
  cloudpayments: "CloudPayments",
  paykeeper: "PayKeeper",
  stripe: "Stripe",
};
const primary = twMerge(styles.primary, "min-h-12 w-full px-4");

export function Component({
  language = "en",
  formId,
  methods,
  seller,
  accountName,
  total,
  ready: hasQuote,
  cart,
}: IComponentPropsExtended) {
  const en = language === "en";
  const id = useId();
  const pay = en ? "Continue to payment" : "Перейти к оплате";
  const [selected, setSelected] = useState<Provider>();
  const provider = methods.find((item) => item === selected) ?? methods[0];
  const ready = hasQuote && Boolean(provider);
  const [direct, setDirect] = useState(false);
  const [review, setReview] = useState(false);
  const [email, setEmail] = useState(studioAccount.email);
  const [comment, setComment] = useState("");
  const [localCart, setLocalCart] = useState({
    open: false,
    containsDeposit: false,
  });
  const { open: cartOpen, containsDeposit: inCart } = cart ?? localCart;
  const setCart = cart?.onChange ?? setLocalCart;
  const dialog = useRef<HTMLDialogElement>(null);
  const open = cartOpen || direct;
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  function close(remove = false) {
    dialog.current?.close();
    setDirect(false);
    setReview(false);
    if (cartOpen) setCart({ open: false, containsDeposit: !remove && inCart });
  }

  return (
    <div
      data-module="rbac"
      data-model="subject"
      data-variant={variant}
      data-id={studioAccount.subject.id}
      className="flex min-w-0 flex-1 flex-col"
    >
      <form
        id={formId}
        className="flex flex-1 flex-col gap-4 @4xl/deposit:gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (inCart) setCart({ open: true, containsDeposit: true });
          else if (ready) setDirect(true);
        }}
      >
        <fieldset disabled={inCart} className="min-w-0">
          <legend className="mb-2 flex items-center gap-2 text-sm font-medium">
            <SharedIcon
              variant="phosphor"
              name="credit-card"
              className="size-5 text-default-muted-foreground"
            />
            {en ? "Payment method" : "Способ оплаты"}
          </legend>
          {methods.length ? (
            <div className="grid gap-2 @[22rem]/deposit:grid-cols-2 @4xl/deposit:grid-cols-1">
              {methods.map((method) => (
                <label
                  key={method}
                  className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-xl border border-default-foreground/25 px-3 py-2 text-sm font-medium hover:border-default-foreground/60 has-checked:border-primary has-checked:bg-primary/10 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary has-disabled:cursor-default"
                >
                  {labels[method]}
                  <input
                    type="radio"
                    name="provider"
                    className="size-5 shrink-0 appearance-none rounded-full border border-default-foreground/60 bg-default checked:border-4 checked:border-primary focus-visible:outline-none"
                    value={method}
                    checked={method === provider}
                    onChange={() => setSelected(method)}
                  />
                </label>
              ))}
            </div>
          ) : (
            <p role="status" className="text-sm">
              {en
                ? "No payment methods are available."
                : "Нет доступных способов оплаты."}
            </p>
          )}
        </fieldset>
        <div className="mt-auto grid gap-2">
          {!inCart && (
            <button type="submit" className={primary} disabled={!ready}>
              {pay}
              <SharedIcon variant="phosphor" name="arrow-right" />
            </button>
          )}
          <button
            type="button"
            className={twMerge(
              styles.button,
              "w-full border-default-foreground/25 px-3 text-default-foreground hover:bg-default-foreground/10",
            )}
            disabled={!inCart && !ready}
            onClick={() => setCart({ open: true, containsDeposit: true })}
          >
            <SharedIcon variant="phosphor" name="shopping-cart" />
            {inCart
              ? en
                ? "Open cart"
                : "Открыть корзину"
              : en
                ? "Add to cart"
                : "Добавить в корзину"}
          </button>
        </div>
      </form>
      {open && (
        <dialog
          ref={dialog}
          onCancel={() => close()}
          aria-labelledby={id + "-dialog"}
          className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-3xl border border-border bg-card p-5 text-foreground backdrop:bg-foreground/40 sm:p-7"
        >
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2
              id={id + "-dialog"}
              className="text-xl font-semibold tracking-tight"
            >
              {direct
                ? en
                  ? "Review payment"
                  : "Проверка платежа"
                : en
                  ? "Cart"
                  : "Корзина"}
            </h2>
            <button
              type="button"
              className={twMerge(styles.secondary, "size-11 p-0")}
              aria-label={en ? "Close" : "Закрыть"}
              onClick={() => close()}
            >
              <SharedIcon variant="phosphor" name="x" />
            </button>
          </div>
          {inCart || direct ? (
            <form
              className="grid min-w-0 gap-4 text-sm"
              onSubmit={(event) => {
                event.preventDefault();
                if (ready && email.trim()) setReview(true);
              }}
            >
              <div className="grid gap-3 rounded-2xl bg-muted p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">{accountName}</p>
                    <p className="mt-1 text-muted-foreground">
                      {seller} · {labels[provider]}
                    </p>
                  </div>
                  {inCart && (
                    <button
                      type="button"
                      className={twMerge(styles.danger, "px-3")}
                      onClick={() => close(true)}
                    >
                      {en ? "Remove" : "Удалить"}
                    </button>
                  )}
                </div>
                <p className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  {en ? "Total to pay" : "К оплате"}
                  <strong className="text-lg font-semibold tabular-nums">
                    {total}
                  </strong>
                </p>
              </div>
              {review ? (
                <>
                  <p role="status" className="leading-6">
                    {en
                      ? "The next step would open " +
                        labels[provider] +
                        ". This preview does not send a payment."
                      : "Далее откроется страница оплаты " +
                        labels[provider] +
                        ". В этом примере платёж не отправляется."}
                  </p>
                  <button
                    autoFocus
                    type="button"
                    className={styles.secondary}
                    onClick={() => setReview(false)}
                  >
                    {en ? "Edit details" : "Изменить данные"}
                  </button>
                </>
              ) : (
                <>
                  <label className={styles.label}>
                    {en ? "Receipt email" : "Email для чека"}
                    <input
                      className={styles.field}
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                    />
                  </label>
                  <label className={styles.label}>
                    {en ? "Comment (optional)" : "Комментарий (необязательно)"}
                    <input
                      className={styles.field}
                      value={comment}
                      onChange={(event) => setComment(event.target.value)}
                    />
                  </label>
                  <p className="text-sm text-muted-foreground">
                    {en
                      ? "Preview only. You won’t be charged."
                      : "Демонстрация. Деньги не спишутся."}
                  </p>
                  <button
                    type="submit"
                    disabled={!ready || !email.trim()}
                    className={primary}
                  >
                    {(en ? "Pay " : "Оплатить ") + total}
                  </button>
                </>
              )}
            </form>
          ) : (
            <p role="status" className="text-sm text-muted-foreground">
              {en ? "Your cart is empty." : "В корзине пока нет товаров."}
            </p>
          )}
        </dialog>
      )}
    </div>
  );
}
