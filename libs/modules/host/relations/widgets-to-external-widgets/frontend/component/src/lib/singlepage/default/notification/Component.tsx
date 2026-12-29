import { IExternalWidgetProps } from "../interface";
import { Component as NotificationModuleWidget } from "@sps/notification/models/widget/frontend/component";

export function Component(props: IExternalWidgetProps) {
  return (
    <NotificationModuleWidget
      language={props.language}
      isServer={props.isServer}
      variant="find-by-id"
      id={props.data.externalWidgetId}
    >
      {({ data: entity }) =>
        entity ? (
          <NotificationModuleWidget
            language={props.language}
            key={entity.id}
            isServer={props.isServer}
            variant={entity.variant as any}
            data={entity}
          />
        ) : null
      }
    </NotificationModuleWidget>
  );
}
