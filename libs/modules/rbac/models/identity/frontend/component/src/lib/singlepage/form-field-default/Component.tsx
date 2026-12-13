import type { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      variant={props.variant}
      data={props.data}
      form={props.form}
      field={props.field}
      type={props.type}
      fill={props.fill}
      className={props.className}
    />
  );
}
