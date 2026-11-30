"use client";

import { useCallback, useRef, useState } from "react";
import {
  OrderMessageKeyboard,
  type OrderMessageKeyboardRows,
} from "./OrderMessageKeyboard";

interface IProps {
  language: string;
  messageId: string;
  rows: OrderMessageKeyboardRows;
  onSelect: (messageId: string, value: string) => Promise<void>;
}

export function DialogMessageKeyboard({
  language,
  messageId,
  rows,
  onSelect,
}: IProps) {
  const active = useRef(false);
  const [pending, setPending] = useState<string | null>(null);
  const select = useCallback(
    async (value: string) => {
      if (active.current) return;
      active.current = true;
      setPending(value);
      try {
        await onSelect(messageId, value);
      } finally {
        active.current = false;
        setPending(null);
      }
    },
    [messageId, onSelect],
  );

  return (
    <OrderMessageKeyboard
      rows={rows}
      fullWidth
      disabled={pending !== null}
      pending={
        pending
          ? {
              value: pending,
              label: language === "ru" ? "Открываем…" : "Opening…",
            }
          : undefined
      }
      onSelect={select}
    />
  );
}
