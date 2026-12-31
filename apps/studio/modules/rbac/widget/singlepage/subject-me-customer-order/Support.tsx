"use client";
import { useState } from "react";
import { settingsFormStyles as styles } from "@sps/shared-ui-shadcn/form/styles";
import { MessageCircle } from "lucide-react";
import { Component as SocialModuleWidget } from "../../../../social/widget";
import type { SocialWidgetChatOverviewDefaultProps } from "../../../../social/widget/singlepage/chat-overview-default/interface";
import type { IComponentProps } from "./interface";

export function Support({
  order,
  language = "ru",
}: Pick<IComponentProps, "order" | "language">) {
  const en = language === "en";
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<
    NonNullable<
      SocialWidgetChatOverviewDefaultProps["conversation"]
    >["messages"]
  >([]);
  const [renew, setRenew] = useState(true);
  if (!order) return null;
  const title = en ? "Order support" : "Поддержка по заказу";
  return (
    <>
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
      {open ? (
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
              messages,
              onSend: (body, attachments) =>
                setMessages((existing) => [
                  ...existing,
                  {
                    id: crypto.randomUUID(),
                    author: en ? "You" : "Вы",
                    role: en ? "Buyer" : "Покупатель",
                    side: "outgoing",
                    body,
                    attachments,
                    time: en ? "Now" : "Сейчас",
                  },
                ]),
            }}
          />
        </section>
      ) : (
        <section className="grid justify-items-start gap-3 rounded-2xl border border-border bg-card p-5 sm:p-6">
          <h3 className="font-semibold">{title}</h3>
          <button
            type="button"
            className={styles.secondary}
            onClick={() => setOpen(true)}
          >
            <MessageCircle className="size-4" aria-hidden />
            {en ? "Message seller" : "Написать продавцу"}
          </button>
        </section>
      )}
    </>
  );
}
