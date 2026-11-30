"use client";
import { useCallback, useRef, useState } from "react";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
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
  const { mutateAsync } = subjectApi.changeStorefrontConversation();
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
        const result = await mutateAsync({
          id: subjectId,
          data: {
            operation: "dialog",
            ...(fromThread && { fromThread: true as const }),
            turn: {
              ...turn,
              language: ru ? "ru" : "en",
              operationKey: retry.current.key,
            },
          },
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
    [mutateAsync, ru, subjectId, onConversation, fromThread],
  );

  return { send, failed, pending };
}
