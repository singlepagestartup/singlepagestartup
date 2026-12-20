import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { ISubjectThreadCreateFormProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      subjectId={props.subjectId}
      profileId={props.profileId}
      chatId={props.chatId}
      cancelHref={props.cancelHref}
    />
  );
}
