import { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      rolesToActions={props.rolesToActions}
      subjectsToRoles={props.subjectsToRoles}
      rolesToEcommerceModuleProducts={props.rolesToEcommerceModuleProducts}
      variant={props.variant}
      id={props.id}
      data={props.data}
      className={props.className}
      language={props.language}
      isServer={props.isServer}
    />
  );
}
