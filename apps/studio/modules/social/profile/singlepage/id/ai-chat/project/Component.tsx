import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { IIdAiChatProjectProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      embedded={props.embedded}
      children={props.children}
      selected={props.selected}
      profileId={props.profileId}
      chatId={props.chatId}
    />
  );
}
