import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { INavbarNavigationProps, INavbarAiChatProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      activeHref={props.activeHref}
      subjectAccount={props.subjectAccount}
      buttonsArrayId={props.buttonsArrayId}
      navigationLayout={props.navigationLayout}
      navigationLabel={props.navigationLabel}
      profileSelect={props.profileSelect}
    />
  );
}
