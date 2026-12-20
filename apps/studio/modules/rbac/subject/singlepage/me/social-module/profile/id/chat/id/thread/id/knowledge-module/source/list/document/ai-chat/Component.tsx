import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { ISubjectKnowledgeDocumentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      subjectId={props.subjectId}
      profileId={props.profileId}
      chatId={props.chatId}
      threadId={props.threadId}
    />
  );
}
