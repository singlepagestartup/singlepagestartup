import { IComponentPropsExtended } from "./interface";
import { Component as Invoice } from "@sps/billing/models/invoice/frontend/component";
import { cn } from "@sps/shared-frontend-client-utils";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="billing"
      data-relation="payment-intents-to-invoices"
      data-id={props.data?.id}
      data-variant={props.variant}
      className={cn("w-full flex", props.data.className, props.className)}
    >
      <Invoice
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.invoiceId}
      >
        {({ data: entity }) =>
          entity ? (
            <Invoice
              language={props.language}
              key={entity.id}
              isServer={props.isServer}
              variant="default"
              data={entity}
            />
          ) : null
        }
      </Invoice>
    </div>
  );
}
