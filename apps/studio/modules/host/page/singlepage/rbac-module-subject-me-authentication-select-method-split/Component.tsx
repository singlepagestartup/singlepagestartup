import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { ILoginPageProps } from "./interface";

export function Component(props: IComponentProps = {}) {
  return (
    <ClientComponent
      variant={props.variant}
      copy={props.copy}
      language={props.language}
      loggedOut={props.loggedOut}
    />
  );
}
