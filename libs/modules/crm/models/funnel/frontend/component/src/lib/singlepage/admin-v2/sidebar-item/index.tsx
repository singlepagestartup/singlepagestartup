import { Component as AdminSidebarItem } from "@sps/shared-frontend-components/singlepage/admin-v2/sidebar-item/Component";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <AdminSidebarItem {...props} type="model" module="crm" name="funnel" />
  );
}
