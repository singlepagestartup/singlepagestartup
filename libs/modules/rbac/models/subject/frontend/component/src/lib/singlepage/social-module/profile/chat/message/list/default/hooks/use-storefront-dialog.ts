"use client";
import { useCallback, useRef, useState } from "react";
import { api } from "@sps/rbac/models/subject/sdk/client";
import { storefrontDialogProduct } from "@sps/rbac/models/subject/sdk/model";
import type {
  IStorefrontConversation,
  TStorefrontDialogTurn,
} from "@sps/rbac/models/subject/sdk/model";
type TurnInput = {
  [Kind in TStorefrontDialogTurn["kind"]]: Omit<
    Extract<TStorefrontDialogTurn, { kind: Kind }>,
    "language" | "operationKey"
  >;
}[TStorefrontDialogTurn["kind"]];

export function useStorefrontDialog(
  subjectId: string,
  language: string,
  onConversation: (conversation: IStorefrontConversation) => void,
  fromThread = false,
) {
  const ru = language === "ru";
  const { mutateAsync: dialog } = api.storefrontDialog();
  const { mutateAsync: order } = api.storefrontDialogOrder();
  const [pending, setPending] = useState<TStorefrontDialogTurn["kind"] | null>(
    null,
  );
  const [failed, setFailed] = useState(false);
  const active = useRef(false);
  const retry = useRef<{
    signature: string;
    files: File[];
    key: string;
  } | null>(null);

  const send = useCallback(
    async (turn: TurnInput, files: File[] = []) => {
      if (active.current) return false;
      active.current = true;
      setPending(turn.kind);
      setFailed(false);
      const signature = JSON.stringify(turn);
      if (
        retry.current?.signature !== signature ||
        retry.current.files.length !== files.length ||
        files.some((file, index) => file !== retry.current?.files[index])
      ) {
        retry.current = { signature, files, key: crypto.randomUUID() };
      }
      try {
        const common = {
          language: ru ? ("ru" as const) : ("en" as const),
          operationKey: retry.current.key,
        };
        const source = fromThread ? { fromThread: true as const } : {};
        const productId =
          turn.kind === "button" && storefrontDialogProduct(turn.value);
        const result =
          turn.kind === "button" && productId
            ? await order({
                id: subjectId,
                productId,
                messageId: turn.messageId,
                data: {
                  ...common,
                  ...source,
                  threadId: turn.threadId,
                  value: turn.value,
                },
              })
            : await dialog({
                id: subjectId,
                data: { ...source, turn: { ...turn, ...common } },
                ...(files.length ? { files } : {}),
              });
        if (!result.conversation)
          throw new Error("The conversation was missing");
        onConversation(result.conversation);
        retry.current = null;
        return true;
      } catch {
        setFailed(true);
        return false;
      } finally {
        active.current = false;
        setPending(null);
      }
    },
    [dialog, order, ru, subjectId, onConversation, fromThread],
  );

  return { send, failed, pending };
}
