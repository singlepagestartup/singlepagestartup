import { Component as Invoice } from "@sps/billing/models/invoice/frontend/component";

export function Component(props: {
  href: string;
  isActive: boolean;
  language: string;
  isServer: boolean;
}) {
  return (
    <Invoice
      language={props.language}
      isServer={props.isServer}
      variant="admin-v2-sidebar-item"
      isActive={props.isActive}
      href={props.href}
    />
  );
}
