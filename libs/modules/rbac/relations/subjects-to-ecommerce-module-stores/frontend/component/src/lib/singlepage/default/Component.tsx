import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as EcommerceModuleStore } from "@sps/ecommerce/models/store/frontend/component";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="rbac"
      data-relation="subjects-to-ecommerce-module-stores"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex flex-col", props.className)}
    >
      <EcommerceModuleStore
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.ecommerceModuleStoreId}
      >
        {({ data: entity }) =>
          entity ? (
            <EcommerceModuleStore
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              dataSource="props"
              data={entity}
              language={props.language}
            >
              {props.children}
            </EcommerceModuleStore>
          ) : null
        }
      </EcommerceModuleStore>
    </div>
  );
}
