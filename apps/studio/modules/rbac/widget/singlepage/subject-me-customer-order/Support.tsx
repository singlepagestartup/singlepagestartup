"use client";
import { useState } from "react";
import { settingsFormStyles as styles } from "@sps/shared-ui-shadcn/form/styles";

import { Component as SocialModuleWidget } from "../../../../social/widget";

import type { IComponentProps } from "./interface";

export function Support({
  order,
  repeatHref,
  supportMessages,
  onMessage,
  language = "ru",
}: Pick<
  IComponentProps,
  "order" | "language" | "repeatHref" | "supportMessages" | "onMessage"
>) {
  const en = language === "en";
  const [confirm, setConfirm] = useState(false);
  const [local, setLocal] = useState<
    NonNullable<IComponentProps["supportMessages"]>
  >([]);
  const [renew, setRenew] = useState(true);
  if (!order) return null;
  const title = en ? "Order support" : "Поддержка по заказу";
  return (
    <>
      {repeatHref && (
        <section className={styles.panel}>
          {confirm ? (
            <div
              className="grid gap-3 text-sm"
              role="group"
              aria-label={en ? "Repeat order" : "Повторить заказ"}
            >
              <h3 className="font-semibold">
                {en
                  ? "Replace the cart contents?"
                  : "Заменить содержимое корзины?"}
              </h3>
              <p>
                {en
                  ? "The same items and quantities will be placed in a new order. If a previous payment is still processing, it could also go through."
                  : "В новый заказ попадут те же позиции и количество. Если прежний платёж ещё обрабатывается банком, он тоже может пройти."}
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  className={styles.secondary}
                  onClick={() => setConfirm(false)}
                >
                  {en ? "Cancel" : "Отмена"}
                </button>
                <a className={styles.primary} href={repeatHref} target="_top">
                  {en ? "Continue to checkout" : "Перейти к оформлению"}
                </a>
              </div>
            </div>
          ) : (
            <button
              className={styles.secondary}
              type="button"
              onClick={() => setConfirm(true)}
            >
              {en ? "Repeat order" : "Повторить заказ"}
            </button>
          )}
        </section>
      )}
      {order.checkout?.subscriptionPeriod && (
        <section className="grid gap-3 justify-items-start rounded-2xl border border-border bg-card p-5 text-sm sm:p-6">
          <h3 className="text-base font-semibold">
            {en ? "Account payment" : "Оплата со счёта"}
          </h3>
          <p>
            {order.checkout.paymentMethod} · {order.checkout.total}
          </p>
          <p role="status" className="text-muted-foreground">
            {renew
              ? en
                ? "Automatic payment is scheduled for the next period."
                : "На следующий период запланировано автоматическое списание с кошелька."
              : en
                ? "Auto-renewal is off."
                : "Автопродление отключено."}
          </p>
          {renew && (
            <button
              className={styles.secondary}
              type="button"
              onClick={() => setRenew(false)}
            >
              {en ? "Turn off auto-renewal" : "Отключить автопродление"}
            </button>
          )}
        </section>
      )}
      <section className="overflow-hidden rounded-2xl border border-border bg-card">
        <SocialModuleWidget
          variant="chat-overview-default"
          embedded
          language={language}
          chat={{
            id: order.id,
            name: title,
            description: (en ? "Order #" : "Заказ №") + order.id,
            icon: "general",
            unread: 0,
          }}
          conversation={{
            thread: {
              id: order.id,
              title,
              excerpt: "",
              date: order.date,
              unread: 0,
            },
            messages: supportMessages ?? local,
            onSend: (body, attachments, discussion) => {
              const message = {
                id: crypto.randomUUID(),
                discussion,
                author: en ? "You" : "Вы",
                role: en ? "Buyer" : "Покупатель",
                side: "outgoing" as const,
                body,
                attachments,
                time: new Date().toLocaleTimeString(en ? "en-GB" : "ru-RU", {
                  timeStyle: "short",
                }),
              };
              if (onMessage) onMessage(message);
              else setLocal((old) => [...old, message]);
            },
          }}
        />
      </section>
    </>
  );
}
