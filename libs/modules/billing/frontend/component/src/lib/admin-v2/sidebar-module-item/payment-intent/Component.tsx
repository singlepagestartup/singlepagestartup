import { Component as PaymentIntent } from "@sps/billing/models/payment-intent/frontend/component";

export function Component(props: {
  href: string;
  isActive: boolean;
  language: string;
  isServer: boolean;
}) {
  return (
    <PaymentIntent
      language={props.language}
      isServer={props.isServer}
      variant="admin-v2-sidebar-item"
      isActive={props.isActive}
      href={props.href}
    />
  );
}
