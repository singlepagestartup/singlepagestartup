import { IComponentPropsExtended } from "./interface";
import { Component as BillingModulePaymentIntent } from "@sps/billing/models/payment-intent/frontend/component";
import { cn } from "@sps/shared-frontend-client-utils";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="ecommerce"
      data-relation="orders-to-billing-module-payment-intents"
      data-id={props.data?.id}
      data-variant={props.variant}
      className={cn("w-full flex", props.data.className, props.className)}
    >
      <BillingModulePaymentIntent
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.billingModulePaymentIntentId}
      >
        {({ data: entity }) =>
          entity ? (
            <BillingModulePaymentIntent
              language={props.language}
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              data={entity}
            />
          ) : null
        }
      </BillingModulePaymentIntent>
    </div>
  );
}
