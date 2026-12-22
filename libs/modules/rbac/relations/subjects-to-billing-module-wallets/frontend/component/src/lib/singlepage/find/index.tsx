import { Component as AdminV2Table } from "../admin-v2/table";
import type { IComponentProps } from "./interface";

export { variant, type IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <AdminV2Table
      variant="admin-v2-table"
      language={props.language}
      isServer={props.isServer}
      skeleton={props.skeleton}
      className={props.className}
      apiProps={props.apiProps}
      billingModuleWalletHref={props.billingModuleWalletHref}
      show={props.show}
      adminForm={props.adminForm}
      detailsForm={props.detailsForm}
      leftModelAdminForm={props.leftModelAdminForm}
      leftModelAdminFormLabel={props.leftModelAdminFormLabel}
      rightModelAdminForm={props.rightModelAdminForm}
      rightModelAdminFormLabel={props.rightModelAdminFormLabel}
    />
  );
}
