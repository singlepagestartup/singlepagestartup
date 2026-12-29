import { IComponentPropsExtended } from "./interface";
import { Component as Product } from "@sps/ecommerce/models/product/frontend/component";
import { cn } from "@sps/shared-frontend-client-utils";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="ecommerce"
      data-relation="categories-to-products"
      data-id={props.data?.id}
      data-variant={props.variant}
      className={cn("w-full flex", props.data.className, props.className)}
    >
      <Product
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.productId}
      >
        {({ data: entity }) =>
          entity ? (
            <Product
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              data={entity}
              language={props.language}
            />
          ) : null
        }
      </Product>
    </div>
  );
}
