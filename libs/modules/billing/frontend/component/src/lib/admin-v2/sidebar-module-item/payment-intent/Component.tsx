import { Component as PaymentIntent } from "@sps/billing/models/payment-intent/frontend/component";
import { isAdminRoute } from "@sps/shared-frontend-client-utils";

export function Component(props: {
  url: string;
  language: string;
  isServer: boolean;
}) {
  const isActive = isAdminRoute(props.url, "billing", "payment-intent");

  return (
    <PaymentIntent
      language={props.language}
      isServer={props.isServer}
      variant="admin-v2-sidebar-item"
      isActive={isActive}
    />
  );
}
