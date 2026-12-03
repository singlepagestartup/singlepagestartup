import { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      language={props.language}
      isServer={props.isServer}
      variant={props.variant}
      data={props.data}
      subjectId={props.subjectId}
      ecommerceModuleStoreId={props.ecommerceModuleStoreId}
      apiProps={props.apiProps}
      className={props.className}
    />
  );
}
