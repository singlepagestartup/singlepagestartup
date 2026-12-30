import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { ISubjectAccountProps } from "./interface";

export function Component(props: IComponentProps = {}) {
  return (
    <ClientComponent
      variant={props.variant}
      signedIn={props.signedIn}
      authorPublished={props.authorPublished}
      user={props.user}
      workspaceLinks={props.workspaceLinks}
      language={props.language}
      onNavigate={props.onNavigate}
    />
  );
}
