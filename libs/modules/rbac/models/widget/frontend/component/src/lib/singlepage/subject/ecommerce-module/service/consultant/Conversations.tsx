"use client";

import { memo } from "react";
import Link from "next/link";
import { Button } from "@sps/shared-ui-shadcn";
import type { IAgentServicesConversation } from "@sps/rbac/models/subject/sdk/model";

interface IConversationProps {
  language: string;
  item: IAgentServicesConversation;
  pending: boolean;
  onResume: (taskId: string) => void;
}

const Conversation = memo(function Conversation({
  language,
  item,
  pending,
  onResume,
}: IConversationProps) {
  const ru = language === "ru";
  const status = {
    active: ru ? "В работе" : "In progress",
    waiting: ru ? "Ожидает действия" : "Awaiting action",
    closed: ru ? "Закрыто" : "Closed",
  }[item.status];

  return (
    <li className="grid gap-2 rounded-lg border border-border bg-card p-3">
      <div>
        <p className="text-sm font-semibold wrap-anywhere">{item.title}</p>
        <p className="text-xs text-muted-foreground">{status}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() => onResume(item.taskId)}
        >
          {pending
            ? ru
              ? "Открываем…"
              : "Opening…"
            : ru
              ? "Открыть переписку"
              : "Open conversation"}
        </Button>
        {item.orderId && (
          <Button asChild variant="ghost" size="sm">
            <Link
              href={`/${language}/rbac/subjects/orders/${encodeURIComponent(item.orderId)}`}
            >
              {ru ? "Открыть заказ" : "View order"}
            </Link>
          </Button>
        )}
      </div>
    </li>
  );
});

interface IConversationsProps {
  language: string;
  items: IAgentServicesConversation[];
  pendingTaskId: string | null;
  onResume: (taskId: string) => void;
}

export function Conversations({
  language,
  items,
  pendingTaskId,
  onResume,
}: IConversationsProps) {
  const ru = language === "ru";
  const groups = [
    {
      title: ru ? "Заказы" : "Orders",
      items: items.filter(({ orderId }) => orderId),
    },
    {
      title: ru ? "Консультации" : "Consultations",
      items: items.filter(({ orderId }) => !orderId),
    },
  ];

  return items.length ? (
    <div className="grid gap-5">
      {groups
        .filter((group) => group.items.length)
        .map((group) => (
          <section key={group.title} className="grid gap-2">
            <h3 className="text-sm font-semibold text-muted-foreground">
              {group.title}
            </h3>
            <ul className="grid gap-2">
              {group.items.map((item) => (
                <Conversation
                  key={item.taskId}
                  language={language}
                  item={item}
                  pending={pendingTaskId === item.taskId}
                  onResume={onResume}
                />
              ))}
            </ul>
          </section>
        ))}
    </div>
  ) : (
    <p className="text-sm text-muted-foreground">
      {ru
        ? "У вас пока нет заказов или консультаций."
        : "You have no orders or consultations yet."}
    </p>
  );
}
