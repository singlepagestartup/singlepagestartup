import { Component as AdminSidebarItem } from "@sps/shared-frontend-components/singlepage/admin-v2/sidebar-item/Component";
import type { IComponentPropsExtended } from "./interface";

export function Component(props: IComponentPropsExtended) {
  return (
    <AdminSidebarItem
      variant={props.variant}
      language={props.language}
      isServer={props.isServer}
      type="model"
      module="billing"
      name="transaction"
      isActive={props.isActive}
      href={props.href}
    />
  );
}
