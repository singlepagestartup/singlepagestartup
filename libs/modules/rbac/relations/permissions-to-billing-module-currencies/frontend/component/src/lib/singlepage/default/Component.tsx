import { cn } from "@sps/shared-frontend-client-utils";
import { IComponentPropsExtended } from "./interface";
import { Component as BillingModuleCurrency } from "@sps/billing/models/currency/frontend/component";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="rbac"
      data-relation="permissions-to-billing-module-currencies"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn(
        "w-full flex flex-col",
        props.data.className,
        props.className,
      )}
    >
      <BillingModuleCurrency
        language={props.language}
        isServer={props.isServer}
        variant="find-by-id"
        id={props.data.billingModuleCurrencyId}
      >
        {({ data: entity }) =>
          entity ? (
            <BillingModuleCurrency
              key={entity.id}
              isServer={props.isServer}
              variant="default"
              data={entity}
              language={props.language}
            />
          ) : null
        }
      </BillingModuleCurrency>
    </div>
  );
}
