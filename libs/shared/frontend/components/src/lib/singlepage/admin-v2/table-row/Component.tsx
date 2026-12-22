import { ReactNode } from "react";
import { IComponentProps, IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component<M extends { id: string }, V>(
  props: IComponentPropsExtended<M, V, IComponentProps<M, V>> & {
    onDelete?: (e: any) => unknown;
    children?: ReactNode;
  },
) {
  return (
    <ClientComponent
      language={props.language}
      isServer={false}
      variant={props.variant}
      data={props.data}
      className={props.className}
      module={props.module}
      name={props.name}
      type={props.type}
      readOnly={props.readOnly}
      deleteLabel={props.deleteLabel}
      getDeleteErrorMessage={props.getDeleteErrorMessage}
      selectionDisabled={props.selectionDisabled}
      preview={props.preview}
      adminForm={props.adminForm}
      detailsForm={props.detailsForm}
      relatedAdminForm={props.relatedAdminForm}
      leftModelAdminForm={props.leftModelAdminForm}
      rightModelAdminForm={props.rightModelAdminForm}
      leftModelAdminFormLabel={props.leftModelAdminFormLabel}
      rightModelAdminFormLabel={props.rightModelAdminFormLabel}
      onDelete={props.onDelete}
    >
      {props.children}
    </ClientComponent>
  );
}
