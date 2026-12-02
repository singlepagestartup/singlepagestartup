import { isAdminRoute } from "@sps/shared-frontend-client-utils";
import { Component as AdminSidebarItem } from "@sps/shared-frontend-components/singlepage/admin-v2/sidebar-item/Component";
import { ADMIN_BASE_PATH } from "@sps/shared-utils";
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
      isActive={isAdminRoute(props.url, "billing", "transaction")}
      href={`/${props.language}${ADMIN_BASE_PATH}/billing/transaction`}
    />
  );
}
