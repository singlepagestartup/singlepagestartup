import type { IComponentProps } from "./interface";
import { SocialWidgetChatOverviewDefault as ClientComponent } from "./ClientComponent";

export type { SocialWidgetChatOverviewDefaultProps } from "./interface";

export function SocialWidgetChatOverviewDefault(props: IComponentProps = {}) {
  return (
    <ClientComponent
      language={props.language}
      embedded={props.embedded}
      navigation={props.navigation}
      settingsOpen={props.settingsOpen}
      onSettingsClose={props.onSettingsClose}
      onThreadSelect={props.onThreadSelect}
      variant={props.variant}
      onChatChange={props.onChatChange}
      chatImage={props.chatImage}
      chat={props.chat}
      conversation={props.conversation}
      onChatImageChange={props.onChatImageChange}
    />
  );
}
