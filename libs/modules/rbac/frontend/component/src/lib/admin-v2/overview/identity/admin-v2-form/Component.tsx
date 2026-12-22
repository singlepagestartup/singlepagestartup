import { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      variant={props.variant}
      data={props.data}
      providerIdentity={props.providerIdentity}
      language={props.language}
      isServer={props.isServer}
      className={props.className}
    />
  );
}
