import { Component as ParentComponent } from "@sps/notification/models/notification/frontend/component";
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
