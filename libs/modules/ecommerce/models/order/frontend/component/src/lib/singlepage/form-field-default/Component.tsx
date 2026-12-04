import { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      language={props.language}
      isServer={props.isServer}
      variant={props.variant}
      data={props.data}
      form={props.form}
      formFieldName={props.formFieldName}
      entityFieldName={props.entityFieldName}
      type={props.type}
      placeholder={props.placeholder}
      className={props.className}
    />
  );
}
