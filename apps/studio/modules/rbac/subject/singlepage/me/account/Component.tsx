import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { ISubjectAccountProps } from "./interface";

export function Component(props: IComponentProps = {}) {
  return (
    <ClientComponent
      variant={props.variant}
      signedIn={props.signedIn}
      showTokens={props.showTokens}
      authorPublished={props.authorPublished}
      user={props.user}
      page={props.page}
      balance={props.balance}
      onNavigate={props.onNavigate}
    />
  );
}
