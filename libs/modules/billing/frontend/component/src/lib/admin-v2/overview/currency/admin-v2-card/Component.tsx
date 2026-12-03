import { Component as ParentComponent } from "@sps/billing/models/currency/frontend/component";
import { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      language={props.language}
      variant="admin-v2-card"
      href={props.href}
      isServer={props.isServer}
    />
  );
}
