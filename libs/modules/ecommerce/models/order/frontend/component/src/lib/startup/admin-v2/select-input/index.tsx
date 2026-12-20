import { Component as ParentComponent } from "../../../singlepage/admin-v2/select-input";
import { Component as ClientComponent } from "./client";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return props.isServer ? (
    <ParentComponent {...props} />
  ) : (
    <ClientComponent {...props} />
  );
}
