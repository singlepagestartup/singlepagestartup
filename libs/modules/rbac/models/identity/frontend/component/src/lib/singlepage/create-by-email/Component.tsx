import type { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      variant={props.variant}
      className={props.className}
      successCallback={props.successCallback}
      language={props.language}
      isServer={props.isServer}
    />
  );
}
