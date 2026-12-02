import { Component as ParentComponent } from "@sps/social/models/action/frontend/component";
import { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      language={props.language}
      isServer={props.isServer}
      variant="admin-v2-card"
    />
  );
}
