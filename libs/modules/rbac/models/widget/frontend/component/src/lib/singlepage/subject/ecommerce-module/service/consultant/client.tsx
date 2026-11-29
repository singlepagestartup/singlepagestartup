"use client";

import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { ConsultantMenu } from "./ConsultantMenu";
import type { IConsultantReaderProps } from "./interface";

export function Component(props: IConsultantReaderProps) {
  const catalog = subjectApi.agentServicesCatalog({});
  const conversations = subjectApi.agentServicesConversations({
    id: props.subject?.id ?? "",
  });
  return (
    <ConsultantMenu
      language={props.language}
      subject={props.subject}
      screen={props.screen}
      onScreenChange={props.onScreenChange}
      catalog={catalog.data}
      catalogPending={catalog.isPending}
      retryCatalog={() => void catalog.refetch()}
      conversations={conversations.data}
      conversationsPending={Boolean(props.subject && conversations.isPending)}
      retryConversations={() => void conversations.refetch()}
    />
  );
}
