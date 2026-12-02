import { Component as Widget } from "@sps/billing/models/widget/frontend/component";
import { isAdminRoute } from "@sps/shared-frontend-client-utils";

export function Component(props: {
  url: string;
  language: string;
  isServer: boolean;
}) {
  const isActive = isAdminRoute(props.url, "billing", "widget");

  return (
    <Widget
      language={props.language}
      isServer={props.isServer}
      variant="admin-v2-sidebar-item"
      isActive={isActive}
    />
  );
}
