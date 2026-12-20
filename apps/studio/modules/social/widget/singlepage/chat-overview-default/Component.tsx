import type { IComponentProps } from "./interface";
import { SocialWidgetChatOverviewDefault as ClientComponent } from "./ClientComponent";

export type { SocialWidgetChatOverviewDefaultProps } from "./interface";

export function SocialWidgetChatOverviewDefault(props: IComponentProps = {}) {
  return (
    <ClientComponent
      variant={props.variant}
      onChatChange={props.onChatChange}
      chatImage={props.chatImage}
      chat={props.chat}
      conversation={props.conversation}
      onChatImageChange={props.onChatImageChange}
    />
  );
}
