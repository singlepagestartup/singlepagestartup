import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentProps) {
  if (props.relationTable) {
    return (
      <ClientComponent
        variant="admin-v2-table"
        language={props.language}
        isServer={props.isServer}
        className={props.className}
        relationTable={props.relationTable}
      />
    );
  }

  return (
    <ClientComponent
      variant="admin-v2-table"
      language={props.language}
      isServer={props.isServer}
      className={props.className}
      apiProps={props.apiProps}
      executionHref={props.executionHref}
      show={props.show}
      detailsForm={props.detailsForm}
      leftModelAdminForm={props.leftModelAdminForm}
      leftModelAdminFormLabel={props.leftModelAdminFormLabel}
      rightModelAdminForm={props.rightModelAdminForm}
      rightModelAdminFormLabel={props.rightModelAdminFormLabel}
    />
  );
}
