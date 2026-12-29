import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as CrmModuleWidget } from "@sps/crm/models/widget/frontend/component";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="rbac"
      data-relation="widgets-to-crm-module-widgets"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex flex-col", props.className)}
    >
      <CrmModuleWidget
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.crmModuleWidgetId}
      >
        {({ data: entity }) =>
          entity ? (
            <CrmModuleWidget
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              data={entity}
              language={props.language}
            />
          ) : null
        }
      </CrmModuleWidget>
    </div>
  );
}
