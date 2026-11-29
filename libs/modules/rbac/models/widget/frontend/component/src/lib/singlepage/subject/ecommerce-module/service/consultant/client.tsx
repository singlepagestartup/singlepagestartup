"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import type {
  IAgentServicesConversation,
  TStorefrontDialogTurn,
} from "@sps/rbac/models/subject/sdk/model";
import { Button } from "@sps/shared-ui-shadcn";
import { ConsultantThread } from "./Thread";
import type { IConsultantReaderProps } from "./interface";

type TurnInput = {
  [Kind in TStorefrontDialogTurn["kind"]]: Omit<
    Extract<TStorefrontDialogTurn, { kind: Kind }>,
    "language" | "operationKey"
  >;
}[TStorefrontDialogTurn["kind"]];

export function Component({ language, subject }: IConsultantReaderProps) {
  const ru = language === "ru";
  const { mutateAsync } = subjectApi.changeAgentServices();
  const [conversation, setConversation] =
    useState<IAgentServicesConversation>();
  const [pending, setPending] = useState<TStorefrontDialogTurn["kind"] | null>(
    null,
  );
  const [failed, setFailed] = useState(false);
  const active = useRef(false);
  const started = useRef(false);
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
          id: subject.id,
          data: {
            operation: "dialog",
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
        setConversation(result.conversation);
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
    [mutateAsync, ru, subject.id],
  );

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void send({ kind: "start" });
  }, [send]);

  const threadId = conversation?.threadId;
  const onSendMessage = useCallback(
    (text: string, files: File[]) =>
      threadId
        ? send({ kind: "text", threadId, text }, files)
        : Promise.resolve(false),
    [send, threadId],
  );
  const onButtonSelect = useCallback(
    (messageId: string, value: string) =>
      threadId
        ? send({ kind: "button", threadId, messageId, value })
        : Promise.resolve(false),
    [send, threadId],
  );

  if (!conversation) {
    return failed ? (
      <div role="alert" className="grid justify-items-start gap-3 p-4 text-sm">
        {ru
          ? "Не удалось открыть переписку."
          : "Could not open the conversation."}
        <Button
          type="button"
          variant="outline"
          onClick={() => void send({ kind: "start" })}
        >
          {ru ? "Повторить" : "Retry"}
        </Button>
      </div>
    ) : (
      <p role="status" className="p-4 text-sm text-muted-foreground">
        {ru ? "Загружаем переписку…" : "Loading conversation…"}
      </p>
    );
  }

  return (
    <>
      <ConsultantThread
        language={language}
        subject={subject}
        chatId={conversation.chatId}
        threadId={conversation.threadId}
        dialog={{
          onSendMessage,
          onButtonSelect,
          isSending: pending === "text",
        }}
      />
      {failed && (
        <p role="alert" className="shrink-0 px-4 pb-3 text-sm text-destructive">
          {ru
            ? "Не удалось выполнить действие. Попробуйте ещё раз."
            : "Could not complete the action. Try again."}
        </p>
      )}
    </>
  );
}
