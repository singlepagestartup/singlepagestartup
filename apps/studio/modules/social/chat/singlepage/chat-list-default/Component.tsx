import type { IComponentProps } from "./interface";
import { SocialWidgetChatListDefault as ClientComponent } from "./ClientComponent";
import { defaultSocialWidgetChatListDefaultProps } from "./fixtures";

export type { SocialWidgetChatListDefaultProps } from "./interface";

export { defaultSocialWidgetChatListDefaultProps } from "./fixtures";

export function SocialWidgetChatListDefault(props?: IComponentProps) {
  const viewProps = { ...defaultSocialWidgetChatListDefaultProps, ...props };
  return (
    <ClientComponent
      language={viewProps.language}
      creating={viewProps.creating}
      compact={viewProps.compact}
      onSettings={viewProps.onSettings}
      onCreatingChange={viewProps.onCreatingChange}
      onDialogClose={viewProps.onDialogClose}
      variant={viewProps.variant}
      selectedId={viewProps.selectedId}
      chatImages={viewProps.chatImages}
      onSelectChat={viewProps.onSelectChat}
      onCreateChat={viewProps.onCreateChat}
      chats={viewProps.chats}
    />
  );
}
