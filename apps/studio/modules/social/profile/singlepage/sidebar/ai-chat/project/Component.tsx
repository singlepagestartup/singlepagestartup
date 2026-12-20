import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { IProfileSidebarProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      selected={props.selected}
      profileId={props.profileId}
      chatId={props.chatId}
    />
  );
}
