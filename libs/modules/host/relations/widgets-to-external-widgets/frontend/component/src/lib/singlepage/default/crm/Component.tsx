import { IExternalWidgetProps } from "../interface";
import { Component as CrmModuleWidget } from "@sps/crm/models/widget/frontend/component";
import { Component as Widget } from "./widget";
import type { IComponentProps as IWidgetProps } from "./widget/interface";

export function Component(props: IExternalWidgetProps) {
  return (
    <CrmModuleWidget
      language={props.language}
      isServer={props.isServer}
      variant="find-by-id"
      id={props.data.externalWidgetId}
    >
      {({ data: entity }) =>
        entity ? (
          <CrmModuleWidget
            key={entity.id}
            isServer={props.isServer}
            dataSource="props"
            data={entity}
            language={props.language}
            variant={entity.variant as any}
          >
            <Widget
              {...props}
              data={entity}
              variant={entity.variant as IWidgetProps["variant"]}
            />
          </CrmModuleWidget>
        ) : null
      }
    </CrmModuleWidget>
  );
}
