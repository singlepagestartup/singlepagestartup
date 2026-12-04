import { Component as ParentComponent } from "@sps/crm/models/request/frontend/component";
import { isAdminRoute } from "@sps/shared-frontend-client-utils";

export function Component(props: {
  url: string;
  language: string;
  isServer: boolean;
}) {
  const isActive = isAdminRoute(props.url, "crm", "request");

  return (
    <ParentComponent
      language={props.language}
      isServer={props.isServer}
      variant="admin-v2-sidebar-item"
      isActive={isActive}
    />
  );
}
