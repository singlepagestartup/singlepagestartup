import type { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      data={props.data}
      isServer={props.isServer}
      variant={props.variant}
      className={props.className}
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
      type={props.type}
      module={props.module}
      name={props.name}
      language={props.language}
    />
  );
}
