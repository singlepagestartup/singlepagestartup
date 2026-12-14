"use client";

import { MessageCircle } from "lucide-react";
import { Button } from "@sps/shared-ui-shadcn/button";
import { api } from "@sps/rbac/models/subject/sdk/client";
import type { IComponentProps } from "./interface";

interface IOrderSupportProps {
  subjectId: string;
  orderId: string;
  language: string;
  renderDiscussion: IComponentProps["renderDiscussion"];
}

export function OrderSupport({
  subjectId,
  orderId,
  language,
  renderDiscussion,
}: IOrderSupportProps) {
  const ru = language === "ru";
  const open = api.ecommerceModuleOrderSupport();
  if (open.data) return renderDiscussion(open.data);
  return (
    <section className="grid justify-items-start gap-3 rounded-2xl border border-border bg-card p-5 text-card-foreground sm:p-6">
      <h3 className="font-semibold">
        {ru ? "Поддержка по заказу" : "Order support"}
      </h3>
      <Button
        variant="outline"
        type="button"
        disabled={open.isPending}
        onClick={() => open.mutate({ id: subjectId, orderId })}
      >
        <MessageCircle className="size-4" aria-hidden="true" />
        {open.isPending
          ? ru
            ? "Открываем чат…"
            : "Opening chat…"
          : ru
            ? "Написать продавцу"
            : "Message seller"}
      </Button>
      {open.isError && (
        <p role="alert" className="text-sm text-destructive">
          {ru
            ? "Не удалось открыть чат. Попробуйте ещё раз."
            : "Could not open the chat. Please try again."}
        </p>
      )}
    </section>
  );
}
