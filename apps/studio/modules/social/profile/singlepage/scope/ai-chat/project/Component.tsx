import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { IProjectScopeProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      children={props.children}
      profileId={props.profileId}
    />
  );
}
