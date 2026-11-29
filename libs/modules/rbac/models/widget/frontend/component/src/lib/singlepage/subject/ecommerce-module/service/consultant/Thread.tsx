"use client";

import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import type { IConsultantThreadProps } from "./interface";

export function ConsultantThread(props: IConsultantThreadProps) {
  const { language, subject, chatId, threadId } = props;
  const profiles = subjectApi.socialModuleProfileFind({
    id: subject.id,
    params: { socialModuleChatId: chatId },
    reactQueryOptions: { retry: false },
  });
  const profile =
    profiles.data?.find(({ variant }) => variant === "default") ||
    profiles.data?.[0];
  const chat = subjectApi.socialModuleProfileFindByIdChatFindById({
    id: subject.id,
    socialModuleProfileId: profile?.id ?? "",
    socialModuleChatId: chatId,
    params: { includeParticipants: true },
    reactQueryOptions: { enabled: Boolean(profile), retry: false },
  });
  const threads = subjectApi.socialModuleChatFindByIdThreadFind({
    id: subject.id,
    socialModuleChatId: chatId,
    params: { threadId },
    reactQueryOptions: { retry: false },
  });
  const thread = threads.data?.find(({ id }) => id === threadId);
  const ru = language === "ru";

  if (profiles.isPending || (profile && chat.isPending) || threads.isPending) {
    return (
      <p role="status" className="p-4 text-sm text-muted-foreground">
        {ru ? "Загружаем переписку…" : "Loading conversation…"}
      </p>
    );
  }
  if (
    !profile ||
    chat.data?.id !== chatId ||
    !thread ||
    profiles.isError ||
    chat.isError ||
    threads.isError
  ) {
    return (
      <p role="alert" className="p-4 text-sm text-muted-foreground">
        {ru
          ? "Не удалось открыть переписку."
          : "Could not open the conversation."}
      </p>
    );
  }

  return (
    <Subject
      isServer={false}
      variant="social-module-profile-chat-message-list-default"
      data={subject}
      language={language}
      socialModuleProfile={profile}
      socialModuleChat={chat.data}
      socialModuleThread={thread}
      socialModuleThreadId={threadId}
      onOrderThreadOpen={props.onOrderThreadOpen}
    />
  );
}
