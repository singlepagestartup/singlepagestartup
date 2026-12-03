import { Component as Currency } from "@sps/billing/models/currency/frontend/component";

export function Component(props: {
  href: string;
  isActive: boolean;
  language: string;
  isServer: boolean;
}) {
  return (
    <Currency
      language={props.language}
      isServer={props.isServer}
      variant="admin-v2-sidebar-item"
      isActive={props.isActive}
      href={props.href}
    />
  );
}
