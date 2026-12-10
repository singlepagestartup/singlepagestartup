import { Component as Widget } from "@sps/billing/models/widget/frontend/component";

export function Component(props: {
  href: string;
  isActive: boolean;
  language: string;
  isServer: boolean;
}) {
  return (
    <Widget
      language={props.language}
      isServer={props.isServer}
      variant="admin-v2-sidebar-item"
      isActive={props.isActive}
      href={props.href}
    />
  );
}
