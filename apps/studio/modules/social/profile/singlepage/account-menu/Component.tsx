import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { IAccountMenuProps } from "./interface";

export function Component(props: IComponentProps = {}) {
  return (
    <ClientComponent
      variant={props.variant}
      workspaceLinks={props.workspaceLinks}
      language={props.language}
      onNavigate={props.onNavigate}
      email={props.email}
      data={props.data}
      settingsHref={props.settingsHref}
      createArticleHref={props.createArticleHref}
      authorHref={props.authorHref}
      ordersHref={props.ordersHref}
      chatsHref={props.chatsHref}
      settingsTarget={props.settingsTarget}
      onSignOut={props.onSignOut}
    />
  );
}
