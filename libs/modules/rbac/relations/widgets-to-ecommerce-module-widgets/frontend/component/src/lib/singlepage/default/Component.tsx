import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as EcommerceModuleWidget } from "@sps/ecommerce/models/widget/frontend/component";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="rbac"
      data-relation="widgets-to-ecommerce-module-widgets"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex flex-col", props.className)}
    >
      <EcommerceModuleWidget
        language={props.language}
        variant="find-by-id"
        skeleton={props.skeleton}
        isServer={props.isServer}
        id={props.data.ecommerceModuleWidgetId}
      >
        {({ data: entity }) =>
          entity ? (
            <EcommerceModuleWidget
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              dataSource="props"
              data={entity}
              language={props.language}
              skeleton={props.skeleton}
              store={props.ecommerceModuleStore}
              storeId={props.ecommerceModuleStoreId}
            >
              {props.children}
            </EcommerceModuleWidget>
          ) : null
        }
      </EcommerceModuleWidget>
    </div>
  );
}
