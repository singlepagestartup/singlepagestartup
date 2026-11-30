"use client";

import { useCallback, useRef, useState } from "react";
import { api } from "@sps/rbac/models/subject/sdk/client";
import type { readStorefrontOrderButtons } from "@sps/rbac/models/subject/sdk/model";
import type { IOrderThreadOpen } from "../interface";
import { OrderMessageKeyboard } from "./OrderMessageKeyboard";

interface IProps {
  subjectId: string;
  language: string;
  messageId: string;
  rows: NonNullable<ReturnType<typeof readStorefrontOrderButtons>>;
  onOrderThreadOpen: IOrderThreadOpen;
}

export function RecommendedServiceOrderButtons({
  subjectId,
  language,
  messageId,
  rows,
  onOrderThreadOpen,
}: IProps) {
  const { mutateAsync } = api.changeStorefrontConversation();
  const activeOrder = useRef<string | null>(null);
  const [orderingId, setOrderingId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const ru = language === "ru";

  const select = useCallback(
    async (value: string) => {
      const button = rows
        .flat()
        .find(({ callback_data }) => callback_data === value);
      if (!button || activeOrder.current) return;
      activeOrder.current = value;
      setOrderingId(value);
      setFailed(false);
      try {
        const { view } = await mutateAsync({
          id: subjectId,
          data: {
            operation: "order-recommendation",
            messageId,
            productId: button.productId,
          },
        });
        if (!view?.orderId)
          throw new Error("The order conversation was missing");
        onOrderThreadOpen(view);
      } catch {
        activeOrder.current = null;
        setOrderingId(null);
        setFailed(true);
      }
    },
    [messageId, mutateAsync, onOrderThreadOpen, rows, subjectId],
  );

  return (
    <OrderMessageKeyboard
      rows={rows}
      fullWidth
      disabled={orderingId !== null}
      pending={
        orderingId
          ? {
              value: orderingId,
              label: ru ? "Открываем заказ…" : "Opening order…",
            }
          : undefined
      }
      error={
        failed
          ? ru
            ? "Не удалось открыть заказ. Попробуйте ещё раз."
            : "Could not open the order. Try again."
          : undefined
      }
      onSelect={select}
    />
  );
}
