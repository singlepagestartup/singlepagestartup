import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as EcommerceModuleProduct } from "@sps/ecommerce/models/product/frontend/component";

export function Component(
  props: Omit<IComponentPropsExtended, "variant"> & {
    variant: "default" | "subscription";
  },
) {
  return (
    <div
      data-module="blog"
      data-relation="articles-to-ecommerce-module-products"
      data-id={props.data?.id}
      data-variant={props.variant}
      className={cn(
        "w-full flex flex-col",
        props.data.className,
        props.className,
      )}
    >
      <EcommerceModuleProduct
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.ecommerceModuleProductId}
      >
        {({ data: entity }) =>
          entity ? (
            <EcommerceModuleProduct
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              data={entity}
              language={props.language}
            />
          ) : null
        }
      </EcommerceModuleProduct>
    </div>
  );
}
