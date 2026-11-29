"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useStorefrontDialog } from "@sps/rbac/models/subject/frontend/component/src/lib/singlepage/social-module/profile/chat/message/list/default/hooks/use-storefront-dialog";
import type { IAgentServicesConversation } from "@sps/rbac/models/subject/sdk/model";
import { Button } from "@sps/shared-ui-shadcn";
import { ConsultantThread } from "./Thread";
import type { IConsultantReaderProps } from "./interface";

export function Component({ language, subject }: IConsultantReaderProps) {
  const ru = language === "ru";
  const [conversation, setConversation] =
    useState<IAgentServicesConversation>();
  const { send, failed, pending } = useStorefrontDialog(
    subject.id,
    language,
    setConversation,
  );
  const started = useRef(false);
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
