import { IComponentPropsExtended } from "./interface";
import { Component as Store } from "@sps/ecommerce/models/store/frontend/component";
import { cn } from "@sps/shared-frontend-client-utils";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="ecommerce"
      data-relation="widgets-to-stores"
      data-id={props.data?.id}
      data-variant={props.variant}
      className={cn("w-full flex", props.data.className, props.className)}
    >
      <Store
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.storeId}
      >
        {({ data: entity }) =>
          entity ? (
            <Store
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              data={entity}
              language={props.language}
            />
          ) : null
        }
      </Store>
    </div>
  );
}
