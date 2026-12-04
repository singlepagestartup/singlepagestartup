import { Component as Rows } from "../table/Component";
import type { IComponentPropsExtended } from "./interface";

export function Component(props: IComponentPropsExtended) {
  return (
    <Rows
      language={props.language}
      isServer={false}
      variant="admin-v2-table"
      data={[props.data]}
      readOnly={props.readOnly}
      className={props.className}
      showSelection={false}
      leftModelAdminForm={props.leftModelAdminForm}
      rightModelAdminForm={props.rightModelAdminForm}
      leftModelAdminFormLabel={props.leftModelAdminFormLabel}
      rightModelAdminFormLabel={props.rightModelAdminFormLabel}
    />
  );
}
