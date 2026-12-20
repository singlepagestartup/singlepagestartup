import type { IComponentPropsExtended } from "../../interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      language={props.language}
      variant={props.variant}
      isServer={props.isServer}
      data={props.data}
      className={props.className}
    />
  );
}
