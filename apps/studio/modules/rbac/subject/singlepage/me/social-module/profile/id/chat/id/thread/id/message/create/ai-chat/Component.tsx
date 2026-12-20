import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { IComponentVariantProps } from "./interface";

export function Component(props: IComponentProps = {}) {
  return (
    <ClientComponent
      variant={props.variant}
      subjectId={props.subjectId}
      profileId={props.profileId}
      chatId={props.chatId}
      threadId={props.threadId}
      sending={props.sending}
      initialError={props.initialError}
    />
  );
}
