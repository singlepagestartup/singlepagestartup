import type { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      variant={props.variant}
      className={props.className}
      form={props.form}
      formFieldName={props.formFieldName}
      label={props.label}
      data={props.data}
    />
  );
}
