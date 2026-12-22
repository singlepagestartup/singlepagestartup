import type { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      children={props.children}
      variant={props.variant}
      data={props.data}
      className={props.className}
      adminForm={props.adminForm}
      type={props.type}
      module={props.module}
      name={props.name}
      language={props.language}
      isServer={props.isServer}
    />
  );
}
