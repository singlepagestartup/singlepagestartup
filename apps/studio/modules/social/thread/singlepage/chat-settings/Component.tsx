import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { SocialChatSettingsProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      title={props.title}
      description={props.description}
      profiles={props.profiles}
      onCloseAutoFocus={props.onCloseAutoFocus}
      open={props.open}
      onOpenChange={props.onOpenChange}
      threads={props.threads}
      memberIds={props.memberIds}
      image={props.image}
      onImageChange={props.onImageChange}
      initialTab={props.initialTab}
      initialThreadId={props.initialThreadId}
      onChatChange={props.onChatChange}
      onThreadsChange={props.onThreadsChange}
      onMembersChange={props.onMembersChange}
    />
  );
}
