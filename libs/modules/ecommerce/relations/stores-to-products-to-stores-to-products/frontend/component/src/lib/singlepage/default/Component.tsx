import { IComponentPropsExtended } from "./interface";
import { Component as TargetOffer } from "@sps/ecommerce/relations/stores-to-products/frontend/component";
import { cn } from "@sps/shared-frontend-client-utils";

export function Component(
  props: Omit<IComponentPropsExtended, "variant"> & {
    variant: "default" | "delivery" | "add-on" | "fulfilled-by";
  },
) {
  return (
    <div
      data-module="ecommerce"
      data-relation="stores-to-products-to-stores-to-products"
      data-id={props.data?.id}
      data-variant={props.variant}
      className={cn("w-full flex", props.data.className, props.className)}
    >
      <TargetOffer
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.targetStoresToProductsId}
      >
        {({ data: entity }) =>
          entity ? (
            <TargetOffer
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              data={entity}
              language={props.language}
            />
          ) : null
        }
      </TargetOffer>
    </div>
  );
}
