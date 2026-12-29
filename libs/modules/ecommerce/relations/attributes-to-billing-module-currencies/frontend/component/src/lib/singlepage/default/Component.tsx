import { IComponentPropsExtended } from "./interface";
import { Component as BillingModuleCurrency } from "@sps/billing/models/currency/frontend/component";
import { cn } from "@sps/shared-frontend-client-utils";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="ecommerce"
      data-relation="attributes-to-billing-module-currencies"
      data-id={props.data?.id}
      data-variant={props.variant}
      className={cn("w-full flex", props.data.className, props.className)}
    >
      <BillingModuleCurrency
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.billingModuleCurrencyId}
      >
        {({ data: entity }) =>
          entity ? (
            <BillingModuleCurrency
              language={props.language}
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              data={entity}
            />
          ) : null
        }
      </BillingModuleCurrency>
    </div>
  );
}
