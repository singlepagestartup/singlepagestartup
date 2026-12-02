import { Component as ParentComponent } from "@sps/notification/models/template/frontend/component";
import { isAdminRoute } from "@sps/shared-frontend-client-utils";

export function Component(props: {
  url: string;
  language: string;
  isServer: boolean;
}) {
  const isActive = isAdminRoute(props.url, "notification", "template");

  return (
    <ParentComponent
      language={props.language}
      isServer={props.isServer}
      variant="admin-v2-sidebar-item"
      isActive={isActive}
    />
  );
}
