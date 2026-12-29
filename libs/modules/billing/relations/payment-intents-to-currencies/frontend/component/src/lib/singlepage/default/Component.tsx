import { IComponentPropsExtended } from "./interface";
import { Component as Currency } from "@sps/billing/models/currency/frontend/component";
import { cn } from "@sps/shared-frontend-client-utils";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="billing"
      data-relation="payment-intents-to-currencies"
      data-id={props.data?.id}
      data-variant={props.variant}
      className={cn("w-full flex", props.data.className, props.className)}
    >
      <Currency
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.currencyId}
      >
        {({ data: entity }) =>
          entity ? (
            <Currency
              language={props.language}
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              data={entity}
            />
          ) : null
        }
      </Currency>
    </div>
  );
}
